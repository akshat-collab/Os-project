const readlineSync = require('readline-sync');
const bcrypt = require('bcryptjs');
const db = require('./db');
const fs = require('fs');
const path = require('path');

let currentUser = null;
const STORAGE_DIR = path.join(__dirname, 'storage');

// Ensure storage directory exists
if (!fs.existsSync(STORAGE_DIR)) {
  fs.mkdirSync(STORAGE_DIR, { recursive: true });
}

// Helper function to add log
async function addLog(action, fileId, details) {
  try {
    await db.query(
      'INSERT INTO logs (user_id, action, file_id, details) VALUES ($1, $2, $3, $4)',
      [currentUser.id, action, fileId, details]
    );
  } catch (error) {
    console.error('Error logging action:', error.message);
  }
}

// Clear screen
function clearScreen() {
  console.clear();
}

// Main menu
function showMainMenu() {
  clearScreen();
  console.log('\n╔════════════════════════════════════════╗');
  console.log('║   SECURE FILE SYSTEM - MAIN MENU      ║');
  console.log('╚════════════════════════════════════════╝');
  console.log(`\nWelcome, ${currentUser.username} (${currentUser.role})\n`);
  console.log('1. Upload File');
  console.log('2. List My Files');
  console.log('3. Download File');
  console.log('4. Delete File');
  console.log('5. Manage Permissions');
  console.log('6. View Activity Logs');
  if (currentUser.role === 'ADMIN') {
    console.log('7. Admin Dashboard');
  }
  console.log('0. Logout\n');

  const choice = readlineSync.question('Enter your choice: ');
  return choice;
}

// Register
async function register() {
  clearScreen();
  console.log('\n╔════════════════════════════════════════╗');
  console.log('║          USER REGISTRATION            ║');
  console.log('╚════════════════════════════════════════╝\n');

  const username = readlineSync.question('Enter username: ');
  const password = readlineSync.question('Enter password: ', { hideEchoBack: true });
  const roleChoice = readlineSync.question('Select role (1=USER, 2=ADMIN): ');
  const role = roleChoice === '2' ? 'ADMIN' : 'USER';

  try {
    const hashedPassword = await bcrypt.hash(password, 10);
    const result = await db.query(
      'INSERT INTO users (username, password, role) VALUES ($1, $2, $3) RETURNING id, username, role',
      [username, hashedPassword, role]
    );

    console.log('\n✅ Registration successful!');
    await addLog('REGISTER', null, `User ${username} registered`);
    readlineSync.question('\nPress Enter to continue...');
    return true;
  } catch (error) {
    console.log('\n❌ Registration failed:', error.message);
    readlineSync.question('\nPress Enter to continue...');
    return false;
  }
}

// Login
async function login() {
  clearScreen();
  console.log('\n╔════════════════════════════════════════╗');
  console.log('║             USER LOGIN                ║');
  console.log('╚════════════════════════════════════════╝\n');

  const username = readlineSync.question('Enter username: ');
  const password = readlineSync.question('Enter password: ', { hideEchoBack: true });

  try {
    const result = await db.query(
      'SELECT * FROM users WHERE username = $1',
      [username]
    );

    if (result.rows.length === 0) {
      console.log('\n❌ Invalid username or password');
      readlineSync.question('\nPress Enter to continue...');
      return false;
    }

    const user = result.rows[0];
    const isValid = await bcrypt.compare(password, user.password);

    if (!isValid) {
      console.log('\n❌ Invalid username or password');
      readlineSync.question('\nPress Enter to continue...');
      return false;
    }

    currentUser = user;
    await addLog('LOGIN', null, `User ${username} logged in`);
    console.log('\n✅ Login successful!');
    readlineSync.question('\nPress Enter to continue...');
    return true;
  } catch (error) {
    console.log('\n❌ Login failed:', error.message);
    readlineSync.question('\nPress Enter to continue...');
    return false;
  }
}

// Upload File
async function uploadFile() {
  clearScreen();
  console.log('\n╔════════════════════════════════════════╗');
  console.log('║            UPLOAD FILE                ║');
  console.log('╚════════════════════════════════════════╝\n');

  let filePath = readlineSync.question('Enter file path to upload: ');
  
  // Remove quotes if present (both single and double quotes)
  filePath = filePath.trim().replace(/^["']|["']$/g, '');
  
  console.log(`\nChecking path: ${filePath}`);

  if (!fs.existsSync(filePath)) {
    console.log('\n❌ File not found!');
    console.log('Please make sure:');
    console.log('  - The file exists at the specified location');
    console.log('  - You have permission to access the file');
    console.log('  - The path is correct (check spelling and spaces)');
    readlineSync.question('\nPress Enter to continue...');
    return;
  }

  // Check if it's a directory
  const stats = fs.statSync(filePath);
  if (stats.isDirectory()) {
    console.log('\n❌ Cannot upload folders! Please select a file.');
    readlineSync.question('\nPress Enter to continue...');
    return;
  }

  try {
    const fileName = path.basename(filePath);
    const fileSize = stats.size;
    const newFileName = `${Date.now()}-${fileName}`;
    const newFilePath = path.join(STORAGE_DIR, newFileName);

    // Copy file to storage
    fs.copyFileSync(filePath, newFilePath);

    // Save to database
    const result = await db.query(
      'INSERT INTO files (filename, file_path, file_size, owner_id) VALUES ($1, $2, $3, $4) RETURNING id',
      [fileName, newFilePath, fileSize, currentUser.id]
    );

    await addLog('UPLOAD', result.rows[0].id, `Uploaded ${fileName}`);
    console.log('\n✅ File uploaded successfully!');
    console.log(`File: ${fileName}`);
    console.log(`Size: ${(fileSize / 1024).toFixed(2)} KB`);
  } catch (error) {
    console.log('\n❌ Upload failed:', error.message);
  }

  readlineSync.question('\nPress Enter to continue...');
}

// List Files
async function listFiles() {
  clearScreen();
  console.log('\n╔════════════════════════════════════════╗');
  console.log('║            MY FILES                   ║');
  console.log('╚════════════════════════════════════════╝\n');

  try {
    const result = await db.query(`
      SELECT DISTINCT f.id, f.filename, f.file_size, f.created_at, u.username as owner
      FROM files f
      JOIN users u ON f.owner_id = u.id
      LEFT JOIN permissions p ON f.id = p.file_id
      WHERE f.owner_id = $1 OR p.user_id = $1
      ORDER BY f.created_at DESC
    `, [currentUser.id]);

    if (result.rows.length === 0) {
      console.log('No files found.\n');
    } else {
      console.log('ID  | Filename                    | Size (KB) | Owner      | Uploaded');
      console.log('─'.repeat(80));
      result.rows.forEach(file => {
        const sizeKB = (file.file_size / 1024).toFixed(2);
        const date = new Date(file.created_at).toLocaleDateString();
        console.log(`${file.id.toString().padEnd(4)}| ${file.filename.padEnd(28)}| ${sizeKB.padEnd(10)}| ${file.owner.padEnd(11)}| ${date}`);
      });
    }
  } catch (error) {
    console.log('❌ Error listing files:', error.message);
  }

  readlineSync.question('\nPress Enter to continue...');
}

// Download File
async function downloadFile() {
  clearScreen();
  console.log('\n╔════════════════════════════════════════╗');
  console.log('║          DOWNLOAD FILE                ║');
  console.log('╚════════════════════════════════════════╝\n');

  const fileId = readlineSync.question('Enter file ID to download: ');

  try {
    // Check if file exists and user has permission
    const fileResult = await db.query(
      'SELECT * FROM files WHERE id = $1',
      [fileId]
    );

    if (fileResult.rows.length === 0) {
      console.log('\n❌ File not found!');
      readlineSync.question('\nPress Enter to continue...');
      return;
    }

    const file = fileResult.rows[0];

    // Check permission
    const permResult = await db.query(
      'SELECT * FROM permissions WHERE file_id = $1 AND user_id = $2',
      [fileId, currentUser.id]
    );

    const isOwner = file.owner_id === currentUser.id;
    const hasReadPermission = permResult.rows.length > 0 && permResult.rows[0].can_read;

    if (!isOwner && !hasReadPermission) {
      console.log('\n❌ You do not have permission to download this file!');
      readlineSync.question('\nPress Enter to continue...');
      return;
    }

    const downloadPath = readlineSync.question('Enter download location (or press Enter for current directory): ') || '.';
    const destPath = path.join(downloadPath, file.filename);

    fs.copyFileSync(file.file_path, destPath);

    await addLog('DOWNLOAD', file.id, `Downloaded ${file.filename}`);
    console.log(`\n✅ File downloaded to: ${destPath}`);
  } catch (error) {
    console.log('\n❌ Download failed:', error.message);
  }

  readlineSync.question('\nPress Enter to continue...');
}

// Delete File
async function deleteFile() {
  clearScreen();
  console.log('\n╔════════════════════════════════════════╗');
  console.log('║           DELETE FILE                 ║');
  console.log('╚════════════════════════════════════════╝\n');

  const fileId = readlineSync.question('Enter file ID to delete: ');

  try {
    const fileResult = await db.query(
      'SELECT * FROM files WHERE id = $1',
      [fileId]
    );

    if (fileResult.rows.length === 0) {
      console.log('\n❌ File not found!');
      readlineSync.question('\nPress Enter to continue...');
      return;
    }

    const file = fileResult.rows[0];

    // Check permission
    const permResult = await db.query(
      'SELECT * FROM permissions WHERE file_id = $1 AND user_id = $2',
      [fileId, currentUser.id]
    );

    const isOwner = file.owner_id === currentUser.id;
    const hasDeletePermission = permResult.rows.length > 0 && permResult.rows[0].can_delete;

    if (!isOwner && !hasDeletePermission) {
      console.log('\n❌ You do not have permission to delete this file!');
      readlineSync.question('\nPress Enter to continue...');
      return;
    }

    const confirm = readlineSync.question(`Are you sure you want to delete "${file.filename}"? (yes/no): `);
    
    if (confirm.toLowerCase() === 'yes') {
      // Delete physical file
      if (fs.existsSync(file.file_path)) {
        fs.unlinkSync(file.file_path);
      }

      // Delete from database
      await db.query('DELETE FROM files WHERE id = $1', [fileId]);
      await addLog('DELETE', fileId, `Deleted ${file.filename}`);
      console.log('\n✅ File deleted successfully!');
    } else {
      console.log('\n❌ Deletion cancelled.');
    }
  } catch (error) {
    console.log('\n❌ Delete failed:', error.message);
  }

  readlineSync.question('\nPress Enter to continue...');
}

// Manage Permissions
async function managePermissions() {
  clearScreen();
  console.log('\n╔════════════════════════════════════════╗');
  console.log('║        MANAGE PERMISSIONS             ║');
  console.log('╚════════════════════════════════════════╝\n');

  const fileId = readlineSync.question('Enter file ID: ');

  try {
    // Check if user owns the file
    const fileResult = await db.query(
      'SELECT * FROM files WHERE id = $1 AND owner_id = $2',
      [fileId, currentUser.id]
    );

    if (fileResult.rows.length === 0) {
      console.log('\n❌ File not found or you do not own this file!');
      readlineSync.question('\nPress Enter to continue...');
      return;
    }

    console.log('\n1. Grant Permission');
    console.log('2. Revoke Permission');
    console.log('3. View Current Permissions');
    console.log('0. Back\n');

    const choice = readlineSync.question('Enter your choice: ');

    switch (choice) {
      case '1':
        await grantPermission(fileId);
        break;
      case '2':
        await revokePermission(fileId);
        break;
      case '3':
        await viewPermissions(fileId);
        break;
    }
  } catch (error) {
    console.log('\n❌ Error:', error.message);
    readlineSync.question('\nPress Enter to continue...');
  }
}

async function grantPermission(fileId) {
  console.log('\n--- Grant Permission ---\n');

  // List all users except current user
  const usersResult = await db.query(
    'SELECT id, username FROM users WHERE id != $1',
    [currentUser.id]
  );

  if (usersResult.rows.length === 0) {
    console.log('No other users found.');
    readlineSync.question('\nPress Enter to continue...');
    return;
  }

  console.log('Available Users:');
  usersResult.rows.forEach(user => {
    console.log(`${user.id}. ${user.username}`);
  });

  const userId = readlineSync.question('\nEnter user ID: ');
  const canRead = readlineSync.question('Grant READ permission? (yes/no): ').toLowerCase() === 'yes';
  const canWrite = readlineSync.question('Grant WRITE permission? (yes/no): ').toLowerCase() === 'yes';
  const canDelete = readlineSync.question('Grant DELETE permission? (yes/no): ').toLowerCase() === 'yes';

  try {
    await db.query(`
      INSERT INTO permissions (file_id, user_id, can_read, can_write, can_delete)
      VALUES ($1, $2, $3, $4, $5)
      ON CONFLICT (file_id, user_id) 
      DO UPDATE SET can_read = $3, can_write = $4, can_delete = $5
    `, [fileId, userId, canRead, canWrite, canDelete]);

    await addLog('PERMISSION_CHANGE', fileId, `Granted permissions to user ${userId}`);
    console.log('\n✅ Permission granted successfully!');
  } catch (error) {
    console.log('\n❌ Failed to grant permission:', error.message);
  }

  readlineSync.question('\nPress Enter to continue...');
}

async function revokePermission(fileId) {
  console.log('\n--- Revoke Permission ---\n');

  const permResult = await db.query(`
    SELECT p.id, u.username, p.can_read, p.can_write, p.can_delete
    FROM permissions p
    JOIN users u ON p.user_id = u.id
    WHERE p.file_id = $1
  `, [fileId]);

  if (permResult.rows.length === 0) {
    console.log('No permissions found for this file.');
    readlineSync.question('\nPress Enter to continue...');
    return;
  }

  console.log('Current Permissions:');
  permResult.rows.forEach(perm => {
    const perms = [];
    if (perm.can_read) perms.push('READ');
    if (perm.can_write) perms.push('WRITE');
    if (perm.can_delete) perms.push('DELETE');
    console.log(`${perm.id}. ${perm.username} - ${perms.join(', ')}`);
  });

  const permId = readlineSync.question('\nEnter permission ID to revoke: ');

  try {
    await db.query('DELETE FROM permissions WHERE id = $1', [permId]);
    await addLog('PERMISSION_CHANGE', fileId, `Revoked permission ${permId}`);
    console.log('\n✅ Permission revoked successfully!');
  } catch (error) {
    console.log('\n❌ Failed to revoke permission:', error.message);
  }

  readlineSync.question('\nPress Enter to continue...');
}

async function viewPermissions(fileId) {
  console.log('\n--- Current Permissions ---\n');

  const permResult = await db.query(`
    SELECT u.username, p.can_read, p.can_write, p.can_delete
    FROM permissions p
    JOIN users u ON p.user_id = u.id
    WHERE p.file_id = $1
  `, [fileId]);

  if (permResult.rows.length === 0) {
    console.log('No permissions granted for this file.');
  } else {
    console.log('User          | READ  | WRITE | DELETE');
    console.log('─'.repeat(45));
    permResult.rows.forEach(perm => {
      console.log(`${perm.username.padEnd(14)}| ${(perm.can_read ? 'Yes' : 'No').padEnd(6)}| ${(perm.can_write ? 'Yes' : 'No').padEnd(6)}| ${perm.can_delete ? 'Yes' : 'No'}`);
    });
  }

  readlineSync.question('\nPress Enter to continue...');
}

// View Activity Logs
async function viewLogs() {
  clearScreen();
  console.log('\n╔════════════════════════════════════════╗');
  console.log('║         ACTIVITY LOGS                 ║');
  console.log('╚════════════════════════════════════════╝\n');

  try {
    const result = await db.query(`
      SELECT l.action, l.details, l.timestamp
      FROM logs l
      WHERE l.user_id = $1
      ORDER BY l.timestamp DESC
      LIMIT 20
    `, [currentUser.id]);

    if (result.rows.length === 0) {
      console.log('No activity logs found.\n');
    } else {
      console.log('Action          | Details                           | Timestamp');
      console.log('─'.repeat(80));
      result.rows.forEach(log => {
        const timestamp = new Date(log.timestamp).toLocaleString();
        console.log(`${log.action.padEnd(16)}| ${log.details.padEnd(38)}| ${timestamp}`);
      });
    }
  } catch (error) {
    console.log('❌ Error fetching logs:', error.message);
  }

  readlineSync.question('\nPress Enter to continue...');
}

// Admin Dashboard
async function adminDashboard() {
  clearScreen();
  console.log('\n╔════════════════════════════════════════╗');
  console.log('║         ADMIN DASHBOARD               ║');
  console.log('╚════════════════════════════════════════╝\n');

  console.log('1. View All Users');
  console.log('2. View All Files');
  console.log('3. View All Logs');
  console.log('4. Delete Any File');
  console.log('0. Back\n');

  const choice = readlineSync.question('Enter your choice: ');

  switch (choice) {
    case '1':
      await viewAllUsers();
      break;
    case '2':
      await viewAllFiles();
      break;
    case '3':
      await viewAllLogs();
      break;
    case '4':
      await adminDeleteFile();
      break;
  }
}

async function viewAllUsers() {
  console.log('\n--- All Users ---\n');

  try {
    const result = await db.query('SELECT id, username, role, created_at FROM users ORDER BY created_at DESC');

    console.log('ID  | Username        | Role   | Joined');
    console.log('─'.repeat(60));
    result.rows.forEach(user => {
      const date = new Date(user.created_at).toLocaleDateString();
      console.log(`${user.id.toString().padEnd(4)}| ${user.username.padEnd(16)}| ${user.role.padEnd(7)}| ${date}`);
    });
  } catch (error) {
    console.log('❌ Error:', error.message);
  }

  readlineSync.question('\nPress Enter to continue...');
}

async function viewAllFiles() {
  console.log('\n--- All Files ---\n');

  try {
    const result = await db.query(`
      SELECT f.id, f.filename, f.file_size, u.username as owner, f.created_at
      FROM files f
      JOIN users u ON f.owner_id = u.id
      ORDER BY f.created_at DESC
    `);

    console.log('ID  | Filename                    | Size (KB) | Owner      | Uploaded');
    console.log('─'.repeat(80));
    result.rows.forEach(file => {
      const sizeKB = (file.file_size / 1024).toFixed(2);
      const date = new Date(file.created_at).toLocaleDateString();
      console.log(`${file.id.toString().padEnd(4)}| ${file.filename.padEnd(28)}| ${sizeKB.padEnd(10)}| ${file.owner.padEnd(11)}| ${date}`);
    });
  } catch (error) {
    console.log('❌ Error:', error.message);
  }

  readlineSync.question('\nPress Enter to continue...');
}

async function viewAllLogs() {
  console.log('\n--- All Activity Logs ---\n');

  try {
    const result = await db.query(`
      SELECT u.username, l.action, l.details, l.timestamp
      FROM logs l
      JOIN users u ON l.user_id = u.id
      ORDER BY l.timestamp DESC
      LIMIT 30
    `);

    console.log('User       | Action          | Details                           | Timestamp');
    console.log('─'.repeat(90));
    result.rows.forEach(log => {
      const timestamp = new Date(log.timestamp).toLocaleString();
      console.log(`${log.username.padEnd(11)}| ${log.action.padEnd(16)}| ${log.details.padEnd(38)}| ${timestamp}`);
    });
  } catch (error) {
    console.log('❌ Error:', error.message);
  }

  readlineSync.question('\nPress Enter to continue...');
}

async function adminDeleteFile() {
  console.log('\n--- Delete File (Admin) ---\n');

  const fileId = readlineSync.question('Enter file ID to delete: ');

  try {
    const fileResult = await db.query('SELECT * FROM files WHERE id = $1', [fileId]);

    if (fileResult.rows.length === 0) {
      console.log('\n❌ File not found!');
      readlineSync.question('\nPress Enter to continue...');
      return;
    }

    const file = fileResult.rows[0];
    const confirm = readlineSync.question(`Delete "${file.filename}"? (yes/no): `);

    if (confirm.toLowerCase() === 'yes') {
      if (fs.existsSync(file.file_path)) {
        fs.unlinkSync(file.file_path);
      }

      await db.query('DELETE FROM files WHERE id = $1', [fileId]);
      await addLog('ADMIN_DELETE', fileId, `Admin deleted ${file.filename}`);
      console.log('\n✅ File deleted successfully!');
    } else {
      console.log('\n❌ Deletion cancelled.');
    }
  } catch (error) {
    console.log('\n❌ Error:', error.message);
  }

  readlineSync.question('\nPress Enter to continue...');
}

// Main Application Loop
async function main() {
  clearScreen();
  console.log('\n╔════════════════════════════════════════╗');
  console.log('║   SECURE FILE SYSTEM - TERMINAL       ║');
  console.log('╚════════════════════════════════════════╝\n');

  console.log('1. Login');
  console.log('2. Register');
  console.log('0. Exit\n');

  const choice = readlineSync.question('Enter your choice: ');

  switch (choice) {
    case '1':
      const loginSuccess = await login();
      if (loginSuccess) {
        await userMenu();
      } else {
        await main();
      }
      break;
    case '2':
      await register();
      await main();
      break;
    case '0':
      console.log('\nGoodbye!');
      process.exit(0);
    default:
      await main();
  }
}

async function userMenu() {
  while (true) {
    const choice = showMainMenu();

    switch (choice) {
      case '1':
        await uploadFile();
        break;
      case '2':
        await listFiles();
        break;
      case '3':
        await downloadFile();
        break;
      case '4':
        await deleteFile();
        break;
      case '5':
        await managePermissions();
        break;
      case '6':
        await viewLogs();
        break;
      case '7':
        if (currentUser.role === 'ADMIN') {
          await adminDashboard();
        }
        break;
      case '0':
        currentUser = null;
        await main();
        return;
    }
  }
}

// Start the application
main().catch(error => {
  console.error('Fatal error:', error);
  process.exit(1);
});
