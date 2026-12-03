import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';

const root = process.cwd();
const apiDir = path.join(root, 'api');
const cmd = process.platform === 'win32' ? 'npx.cmd' : 'npx';

function zipDir(srcDir, zipFilePath) {
  if (fs.existsSync(zipFilePath)) fs.rmSync(zipFilePath, { force: true });
  let zipped = false;
  try {
    execFileSync('zip', ['-rq', zipFilePath, '.'], { cwd: srcDir });
    zipped = true;
  } catch {
    if (process.platform === 'win32') {
      const psScript = `
        Add-Type -AssemblyName System.IO.Compression
        Add-Type -AssemblyName System.IO.Compression.FileSystem
        $src = (Resolve-Path '${srcDir.replace(/'/g, "''")}').Path
        $dst = '${zipFilePath.replace(/'/g, "''")}'
        if (Test-Path $dst) { Remove-Item -Force $dst }
        $archive = [System.IO.Compression.ZipFile]::Open($dst, [System.IO.Compression.ZipArchiveMode]::Create)
        try {
          Get-ChildItem -Path $src -Recurse -File -Force | ForEach-Object {
            $rel = $_.FullName.Substring($src.Length + 1).Replace('\\', '/')
            [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($archive, $_.FullName, $rel, [System.IO.Compression.CompressionLevel]::Optimal) | Out-Null
          }
        } finally {
          $archive.Dispose()
        }
      `;
      execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', psScript]);
      zipped = true;
    }
  }
  return zipped && fs.existsSync(zipFilePath);
}

function assembleBundle(outDir, targetDir, zipFilePath) {
  fs.rmSync(targetDir, { recursive: true, force: true });
  fs.mkdirSync(targetDir, { recursive: true });
  fs.cpSync(outDir, targetDir, { recursive: true });
  fs.cpSync(apiDir, path.join(targetDir, 'api'), {
    recursive: true,
    filter: (src) => !src.endsWith('config.production.php'),
  });
  // Ensure the latest .htaccess is copied from public/.htaccess
  fs.copyFileSync(path.join(root, 'public', '.htaccess'), path.join(targetDir, '.htaccess'));

  const success = zipDir(targetDir, zipFilePath);
  if (success) {
    const size = (fs.statSync(zipFilePath).size / 1024).toFixed(0);
    console.log(`✓ Created archive: ${path.basename(zipFilePath)} (${size} KB)`);
  } else {
    console.warn(`! Failed to zip ${targetDir}`);
  }
  return success;
}

// 1. Package current subfolder build (/shareauto)
const subfolderDeployDir = path.join(root, 'deploy-subfolder');
const subfolderZip = path.join(root, 'deploy-shareauto-subfolder.zip');
console.log('--- Packaging Subfolder Build (/shareauto) ---');
assembleBundle(path.join(root, 'out'), subfolderDeployDir, subfolderZip);

// 2. Build root export (basePath: "")
console.log('\n--- Building Root/Subdomain Export (basePath: "") ---');
const rootEnv = {
  ...process.env,
  NEXT_BUILD_MODE: 'export',
  NEXT_PUBLIC_BASE_PATH: '',
};
const buildRes = spawnSync(cmd, ['next', 'build'], {
  stdio: 'inherit',
  env: rootEnv,
  shell: true,
});
if (buildRes.status !== 0) {
  console.error('Error during root next build');
  process.exit(buildRes.status ?? 1);
}

// 3. Package root export
const rootDeployDir = path.join(root, 'deploy');
const rootZip = path.join(root, 'deploy-shareauto.zip');
const subdomainZip = path.join(root, 'deploy-godaddy-subdomain.zip');
console.log('\n--- Packaging Root/Subdomain Build ---');
assembleBundle(path.join(root, 'out'), rootDeployDir, rootZip);
fs.copyFileSync(rootZip, subdomainZip);
console.log(`✓ Copied to alias: deploy-godaddy-subdomain.zip`);

console.log('\n=============================================');
console.log('All GoDaddy deployment packages created successfully!');
console.log('1. deploy-shareauto-subfolder.zip -> For hosting at domain.com/shareauto/');
console.log('2. deploy-shareauto.zip           -> For hosting at auto.domain.com/ (subdomain) or domain.com/ (root)');
console.log('=============================================');
