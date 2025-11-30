import { spawn } from "child_process";

let isRunning = false;

interface GitResult {
  success: boolean;
  message: string;
  logs?: string[];
}

function sanitizeOutput(output: string): string {
  return output
    .replace(/https?:\/\/[^@]+@/g, 'https://***@')
    .replace(/ghp_[a-zA-Z0-9]+/g, '***')
    .replace(/github_pat_[a-zA-Z0-9_]+/g, '***');
}

function runGitCommand(args: string[], env?: NodeJS.ProcessEnv): Promise<{ stdout: string; stderr: string; code: number }> {
  return new Promise((resolve) => {
    const gitEnv = {
      ...process.env,
      ...env,
      GIT_TERMINAL_PROMPT: "0",
    };

    const proc = spawn("git", args, { env: gitEnv, cwd: process.cwd() });
    
    let stdout = "";
    let stderr = "";

    proc.stdout.on("data", (data) => {
      stdout += data.toString();
    });

    proc.stderr.on("data", (data) => {
      stderr += data.toString();
    });

    proc.on("close", (code) => {
      resolve({ stdout, stderr, code: code || 0 });
    });

    proc.on("error", (err) => {
      resolve({ stdout, stderr: err.message, code: 1 });
    });
  });
}

export async function pushToGitHub(commitMessage?: string): Promise<GitResult> {
  if (isRunning) {
    return { success: false, message: "A git operation is already in progress" };
  }

  const token = process.env.GITHUB_TOKEN;
  if (!token) {
    return { success: false, message: "GITHUB_TOKEN secret is not configured" };
  }

  isRunning = true;
  const logs: string[] = [];

  try {
    const statusResult = await runGitCommand(["status", "--porcelain"]);
    logs.push(`Status check: ${statusResult.stdout || "(clean)"}`);

    const hasChanges = statusResult.stdout.trim().length > 0;

    if (hasChanges) {
      const addResult = await runGitCommand(["add", "-A"]);
      if (addResult.code !== 0) {
        return { success: false, message: sanitizeOutput(addResult.stderr), logs };
      }
      logs.push("Staged all changes");

      const message = commitMessage || `Auto-commit from Admin Dashboard - ${new Date().toISOString()}`;
      const commitResult = await runGitCommand(["commit", "-m", message]);
      if (commitResult.code !== 0 && !commitResult.stderr.includes("nothing to commit")) {
        return { success: false, message: sanitizeOutput(commitResult.stderr), logs };
      }
      logs.push(`Committed: ${message}`);
    } else {
      logs.push("No changes to commit");
    }

    const remoteResult = await runGitCommand(["remote", "-v"]);
    logs.push(`Remotes: ${sanitizeOutput(remoteResult.stdout)}`);

    if (!remoteResult.stdout.includes("github.com")) {
      return { success: false, message: "No GitHub remote found. Please add a GitHub remote first.", logs };
    }

    const branchResult = await runGitCommand(["branch", "--show-current"]);
    const currentBranch = branchResult.stdout.trim() || "main";
    logs.push(`Current branch: ${currentBranch}`);

    const remoteUrl = await runGitCommand(["remote", "get-url", "origin"]);
    let pushUrl = remoteUrl.stdout.trim();
    
    if (pushUrl.startsWith("https://github.com/")) {
      pushUrl = pushUrl.replace("https://github.com/", `https://${token}@github.com/`);
    } else if (pushUrl.startsWith("https://") && pushUrl.includes("github.com")) {
      pushUrl = pushUrl.replace(/https:\/\/[^@]*@?github\.com\//, `https://${token}@github.com/`);
    }

    const pushResult = await runGitCommand(["push", pushUrl, currentBranch]);
    
    if (pushResult.code !== 0) {
      return { 
        success: false, 
        message: sanitizeOutput(pushResult.stderr || pushResult.stdout || "Push failed"), 
        logs 
      };
    }

    logs.push("Push successful!");
    return { success: true, message: "Successfully pushed to GitHub", logs };

  } catch (error) {
    return { 
      success: false, 
      message: error instanceof Error ? error.message : "Unknown error", 
      logs 
    };
  } finally {
    isRunning = false;
  }
}
