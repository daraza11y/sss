const express = require('express');
const sqlite3 = require('sqlite3').verbose();
const cors = require('cors');
const path = require('path');

const app = express();
const PORT = 3000;

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));

// Initialize SQLite Database
const dbPath = path.join(__dirname, 'users.db');
let db;

function openDatabase() {
  return new Promise((resolve, reject) => {
    db = new sqlite3.Database(dbPath, (err) => {
      if (err) {
        console.error('❌ Error opening database:', err);
        reject(err);
      } else {
        console.log('✅ Connected to SQLite database');
        initializeDatabase();
        resolve();
      }
    });
  });
}

// Initialize database table
function initializeDatabase() {
  db.serialize(() => {
    db.run(`
      CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        email_or_phone TEXT NOT NULL UNIQUE,
        password TEXT NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `, (err) => {
      if (err) {
        console.error('❌ Error creating table:', err);
      } else {
        console.log('✅ Users table ready');
      }
    });
  });
}

// Routes

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', message: 'Server is running' });
});

// Signup endpoint
app.post('/api/signup', (req, res) => {
  try {
    const { emailOrPhone, password } = req.body;

    console.log('📝 Signup attempt:', { emailOrPhone, password: '***' });

    // Validation
    if (!emailOrPhone || !password) {
      console.log('❌ Missing fields');
      return res.status(400).json({ error: 'Email/phone and password are required' });
    }

    const emailOrPhoneInput = String(emailOrPhone).trim();
    const passwordString = String(password);

    // Email or Phone validation
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    const phoneRegex = /^[0-9]{10,15}$/; // 10-15 digits
    const isEmail = emailRegex.test(emailOrPhoneInput);
    const isPhone = phoneRegex.test(emailOrPhoneInput.replace(/[\s\-\+\(\)]/g, ''));

    if (!isEmail && !isPhone) {
      console.log('❌ Invalid email or phone:', emailOrPhoneInput);
      return res.status(400).json({ error: 'Please enter a valid email address or phone number (10-15 digits)' });
    }

    if (emailOrPhoneInput.length < 5) {
      console.log('❌ Email/phone too short');
      return res.status(400).json({ error: 'Email or phone must be at least 5 characters' });
    }

    if (passwordString.length < 3) {
      console.log('❌ Password too short');
      return res.status(400).json({ error: 'Password must be at least 3 characters' });
    }

    // Insert into database
    const sql = `INSERT INTO users (email_or_phone, password) VALUES (?, ?)`;
    db.run(sql, [emailOrPhoneInput, passwordString], function(err) {
      if (err) {
        console.log('❌ Database error:', err.message);
        if (err.message.includes('UNIQUE')) {
          return res.status(400).json({ error: 'This email or phone number is already registered' });
        }
        return res.status(500).json({ error: 'Error creating account: ' + err.message });
      }

      console.log('✅ Account created successfully, ID:', this.lastID);
      res.status(201).json({
        success: true,
        message: 'Account created successfully!',
        id: this.lastID
      });
    });

  } catch (error) {
    console.error('❌ Signup error:', error);
    res.status(500).json({ error: 'Server error: ' + error.message });
  }
});

// Get all users endpoint
app.get('/api/users', (req, res) => {
  try {
    const sql = `SELECT id, email_or_phone, password, created_at FROM users ORDER BY created_at DESC`;

    db.all(sql, [], (err, rows) => {
      if (err) {
        console.error('❌ Error fetching users:', err);
        return res.status(500).json({ error: 'Error fetching users: ' + err.message });
      }
      console.log('✅ Fetched', rows.length, 'users');
      res.json(rows || []);
    });
  } catch (error) {
    console.error('❌ Get users error:', error);
    res.status(500).json({ error: 'Server error: ' + error.message });
  }
});

// Get user by ID
app.get('/api/users/:id', (req, res) => {
  try {
    const { id } = req.params;
    const sql = `SELECT * FROM users WHERE id = ?`;

    db.get(sql, [id], (err, row) => {
      if (err) {
        console.error('❌ Error fetching user:', err);
        return res.status(500).json({ error: 'Error fetching user' });
      }
      if (!row) {
        return res.status(404).json({ error: 'User not found' });
      }
      res.json(row);
    });
  } catch (error) {
    console.error('❌ Get user error:', error);
    res.status(500).json({ error: 'Server error: ' + error.message });
  }
});

// Delete user endpoint
app.delete('/api/users/:id', (req, res) => {
  try {
    const { id } = req.params;
    const sql = `DELETE FROM users WHERE id = ?`;

    db.run(sql, [id], function(err) {
      if (err) {
        console.error('❌ Error deleting user:', err);
        return res.status(500).json({ error: 'Error deleting user' });
      }
      console.log('✅ User deleted, ID:', id);
      res.json({ success: true, message: 'User deleted' });
    });
  } catch (error) {
    console.error('❌ Delete user error:', error);
    res.status(500).json({ error: 'Server error: ' + error.message });
  }
});

// Serve HTML files
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.get('/dashboard', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'dashboard.html'));
});

// NOTE: index.html links to a "/login" page that has no route or file yet.
// Add one (e.g. app.get('/login', ...) + public/login.html) if you want that link to work.

// 404 handler
app.use((req, res) => {
  res.status(404).json({ error: 'Not found' });
});

// Start server
async function startServer() {
  try {
    await openDatabase();

    app.listen(PORT, () => {
      console.log('\n' + '='.repeat(50));
      console.log('🚀 Server running at http://localhost:' + PORT);
      console.log('📝 Signup page: http://localhost:' + PORT);
      console.log('📊 Dashboard: http://localhost:' + PORT + '/dashboard');
      console.log('='.repeat(50) + '\n');
    });
  } catch (error) {
    console.error('Failed to start server:', error);
    process.exit(1);
  }
}

startServer();

// Handle shutdown
process.on('SIGINT', () => {
  console.log('\n\nClosing database...');
  if (db) {
    db.close((err) => {
      if (err) {
        console.error('Error closing database:', err);
      } else {
        console.log('✅ Database closed');
      }
      process.exit(0);
    });
  } else {
    process.exit(0);
  }
});
