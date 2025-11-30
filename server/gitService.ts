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

  const githubRepoUrl = process.env.GITHUB_REPO_URL;
  if (!githubRepoUrl) {
    return { success: false, message: "GITHUB_REPO_URL is not configured. Please set it to your repository URL (e.g., https://github.com/username/repo)" };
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

    const branchResult = await runGitCommand(["branch", "--show-current"]);
    const currentBranch = branchResult.stdout.trim() || "main";
    logs.push(`Current branch: ${currentBranch}`);

    let repoUrl = githubRepoUrl.trim();
    if (!repoUrl.endsWith('.git')) {
      repoUrl = repoUrl + '.git';
    }
    
    let pushUrl: string;
    if (repoUrl.startsWith("https://github.com/")) {
      pushUrl = repoUrl.replace("https://github.com/", `https://${token}@github.com/`);
    } else if (repoUrl.startsWith("git@github.com:")) {
      const repoPath = repoUrl.replace("git@github.com:", "");
      pushUrl = `https://${token}@github.com/${repoPath}`;
    } else {
      return { success: false, message: "Invalid GitHub repository URL format", logs };
    }

    logs.push(`Pushing to branch: ${currentBranch}`);

    const pushResult = await runGitCommand(["push", pushUrl, `HEAD:${currentBranch}`, "--force"]);
    
    if (pushResult.code !== 0) {
      const errorMsg = pushResult.stderr || pushResult.stdout || "Push failed";
      if (errorMsg.includes("Repository not found") || errorMsg.includes("not found")) {
        return { 
          success: false, 
          message: "Repository not found. Check that the repository exists and your token has access.", 
          logs 
        };
      }
      if (errorMsg.includes("Permission") || errorMsg.includes("403")) {
        return { 
          success: false, 
          message: "Permission denied. Ensure your token has 'repo' scope permissions.", 
          logs 
        };
      }
      return { 
        success: false, 
        message: sanitizeOutput(errorMsg), 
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
