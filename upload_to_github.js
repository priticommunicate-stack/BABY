/**
 * GitHub API Direct Uploader for Babies Project
 * Target Repo: https://github.com/priticommunicate-stack/BABY
 */

const fs = require('fs');
const path = require('path');
const https = require('https');

const REPO_OWNER = 'priticommunicate-stack';
const REPO_NAME = 'BABY';
const BRANCH = 'main';

// Pass your GitHub Personal Access Token as an argument or environment variable GITHUB_TOKEN
const GITHUB_TOKEN = process.argv[2] || process.env.GITHUB_TOKEN;

if (!GITHUB_TOKEN) {
  console.log('\n❌ GitHub Personal Access Token required!');
  console.log('Usage: node upload_to_github.js YOUR_GITHUB_TOKEN\n');
  process.exit(1);
}

function request(method, apiPath, bodyData) {
  return new Promise((resolve, reject) => {
    const dataString = bodyData ? JSON.stringify(bodyData) : null;
    const req = https.request({
      hostname: 'api.github.com',
      path: apiPath,
      method: method,
      headers: {
        'User-Agent': 'NodeJS-GitHub-Uploader',
        'Authorization': `token ${GITHUB_TOKEN}`,
        'Content-Type': 'application/json',
        'Accept': 'application/vnd.github.v3+json',
        ...(dataString ? { 'Content-Length': Buffer.byteLength(dataString) } : {})
      }
    }, (res) => {
      let body = '';
      res.on('data', chunk => body += chunk);
      res.on('end', () => {
        try {
          const json = body ? JSON.parse(body) : {};
          if (res.statusCode >= 200 && res.statusCode < 300) {
            resolve(json);
          } else {
            reject(new Error(`API Error [${res.statusCode}]: ${json.message || body}`));
          }
        } catch (e) {
          reject(e);
        }
      });
    });

    req.on('error', reject);
    if (dataString) req.write(dataString);
    req.end();
  });
}

function getFilesRecursively(dir, fileList = []) {
  const files = fs.readdirSync(dir);
  files.forEach(file => {
    const filePath = path.join(dir, file);
    const stat = fs.statSync(filePath);
    if (stat.isDirectory()) {
      if (file !== 'node_modules' && file !== '.git' && file !== '.npm-cache') {
        getFilesRecursively(filePath, fileList);
      }
    } else {
      if (file !== 'upload_to_github.js' && file !== 'package-lock.json') {
        fileList.push(filePath);
      }
    }
  });
  return fileList;
}

async function uploadProject() {
  try {
    console.log(`\n🚀 Uploading Babies project to https://github.com/${REPO_OWNER}/${REPO_NAME} ...`);

    const files = getFilesRecursively(__dirname);
    console.log(`📦 Found ${files.length} files to upload.`);

    for (const filePath of files) {
      const relativePath = path.relative(__dirname, filePath).replace(/\\/g, '/');
      const content = fs.readFileSync(filePath, 'base64');

      // Check if file exists to get SHA for update
      let sha = undefined;
      try {
        const existing = await request('GET', `/repos/${REPO_OWNER}/${REPO_NAME}/contents/${relativePath}?ref=${BRANCH}`);
        sha = existing.sha;
      } catch (e) {
        // File does not exist yet
      }

      console.log(`⬆️  Uploading ${relativePath}...`);
      await request('PUT', `/repos/${REPO_OWNER}/${REPO_NAME}/contents/${relativePath}`, {
        message: `Upload ${relativePath}`,
        content: content,
        branch: BRANCH,
        ...(sha ? { sha } : {})
      });
    }

    console.log(`\n✅ SUCCESS! All files uploaded to https://github.com/${REPO_OWNER}/${REPO_NAME}`);
  } catch (err) {
    console.error('\n❌ Upload Failed:', err.message);
  }
}

uploadProject();
