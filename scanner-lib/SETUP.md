# Setup Guide: Publishing Your Private Scanner Library

Follow these steps to publish your ID card scanner library to a private GitHub repository and use it in other Replit projects.

## Step 1: Create GitHub Personal Access Token

1. Go to GitHub Settings → Developer settings → Personal access tokens → **Tokens (classic)**
2. Click "Generate new token (classic)"
3. Give it a descriptive name (e.g., "Replit Scanner Library")
4. Select scopes:
   - ✅ `repo` (Full control of private repositories)
   - ✅ `read:packages` (Download packages from GitHub Package Registry)
5. Click "Generate token"
6. **Copy the token** - you won't be able to see it again!

## Step 2: Initialize Git Repository in scanner-lib

```bash
cd scanner-lib
git init
git add .
git commit -m "Initial commit: ID card scanner library v1.0.0"
```

## Step 3: Create Private GitHub Repository

1. Go to https://github.com/new
2. Repository name: `id-card-scanner` (or your preferred name)
3. Description: "React library for scanning driver's licenses, ID cards, and payment cards"
4. **Make it Private** ✅
5. **Do NOT** initialize with README, .gitignore, or license (we already have these)
6. Click "Create repository"

## Step 4: Push to GitHub

Replace `yourusername` with your actual GitHub username:

```bash
git remote add origin https://github.com/yourusername/id-card-scanner.git
git branch -M main
git push -u origin main
```

If prompted for credentials:
- Username: your GitHub username
- Password: **paste your Personal Access Token** (not your actual password)

## Step 5: Use in Other Replit Projects

### Option A: Add to package.json (Recommended)

Edit your project's `package.json` and add:

```json
{
  "dependencies": {
    "@yourname/id-card-scanner": "git+https://YOUR_TOKEN@github.com/yourusername/id-card-scanner.git#main"
  }
}
```

Replace:
- `YOUR_TOKEN` with your GitHub Personal Access Token
- `yourusername` with your GitHub username
- `@yourname` can be any scoped name you prefer

Then run:
```bash
npm install
```

### Option B: Use Replit Secrets (More Secure)

1. In Replit, go to Tools → Secrets
2. Create a new secret:
   - Key: `GIT_TOKEN`
   - Value: your GitHub Personal Access Token

3. Modify `package.json`:
```json
{
  "dependencies": {
    "@yourname/id-card-scanner": "git+https://$GIT_TOKEN@github.com/yourusername/id-card-scanner.git#main"
  }
}
```

4. Install:
```bash
npm install
```

## Step 6: Import and Use in Your Code

```typescript
import {
  createCodeReader,
  parseAAMVA,
  drawScanRegion,
  captureImageFromVideo,
  playSuccessBeep,
  generatePageQRCode,
  type ScanResult,
  type AAMVAFields,
} from '@yourname/id-card-scanner';

// Use the library functions as shown in README.md
const codeReader = createCodeReader();
// ... rest of your code
```

## Updating the Library

When you make changes to the library:

```bash
cd scanner-lib
git add .
git commit -m "Description of changes"
git push
```

Then in projects using the library:

```bash
npm update @yourname/id-card-scanner
# Or force reinstall
npm install @yourname/id-card-scanner --force
```

## Versioning (Optional but Recommended)

To create versioned releases:

```bash
cd scanner-lib

# Update version in package.json
# Then create a git tag
git tag v1.0.0
git push origin v1.0.0
```

Use specific versions in your projects:

```json
{
  "dependencies": {
    "@yourname/id-card-scanner": "git+https://YOUR_TOKEN@github.com/yourusername/id-card-scanner.git#v1.0.0"
  }
}
```

## Troubleshooting

### "fatal: could not read Username"
- Make sure you're using HTTPS URL (not SSH)
- Include your token in the URL: `https://YOUR_TOKEN@github.com/...`

### "Authentication failed"
- Verify your Personal Access Token has `repo` scope
- Token might be expired - create a new one
- Make sure you're using the token as password, not your GitHub password

### "Package not found" in other projects
- Verify the repository URL is correct
- Ensure the token has read access to the repository
- Try clearing npm cache: `npm cache clean --force`

### Changes not appearing after update
- Force reinstall: `npm install @yourname/id-card-scanner --force`
- Clear Replit cache and restart the workflow

## Security Best Practices

1. **Never commit tokens to git** - Use Replit Secrets instead
2. **Use scoped tokens** - Only grant necessary permissions
3. **Rotate tokens periodically** - GitHub allows creating multiple tokens
4. **Don't share tokens** - Each developer should use their own token

## Next Steps

See `README.md` for:
- Complete API documentation
- Usage examples
- Type definitions
- Building instructions
