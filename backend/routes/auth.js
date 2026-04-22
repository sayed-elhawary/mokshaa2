const express = require('express');
const bcrypt = require('bcryptjs');
const { body, validationResult } = require('express-validator');
const { getDb } = require('../database');
const { generateTokens } = require('../middleware/auth');
const jwt = require('jsonwebtoken');

const router = express.Router();

// تسجيل الدخول
router.post('/login', [
  body('email').isEmail().withMessage('البريد الإلكتروني غير صحيح'),
  body('password').isLength({ min: 6 }).withMessage('كلمة المرور قصيرة جداً')
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ message: errors.array()[0].msg });
  }

  const { email, password } = req.body;
  const db = getDb();

  try {
    const user = await db.get('SELECT * FROM users WHERE email = ?', email);
    
    if (!user) {
      return res.status(401).json({ message: 'Invalid credentials' });
    }

    const isValidPassword = await bcrypt.compare(password, user.password);
    if (!isValidPassword) {
      return res.status(401).json({ message: 'Invalid credentials' });
    }

    const { accessToken, refreshToken } = generateTokens(user.id);

    // حفظ refresh token في قاعدة البيانات
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 30);
    await db.run(
      'INSERT INTO refresh_tokens (user_id, token, expires_at) VALUES (?, ?, ?)',
      [user.id, refreshToken, expiresAt.toISOString()]
    );

    res.json({
      token: accessToken,
      refresh_token: refreshToken,
      user: {
        id: user.id,
        name: `${user.first_name} ${user.last_name}`,
        email: user.email,
        phone: user.phone,
        role: user.role
      }
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
});

// تسجيل مستخدم جديد
router.post('/register', [
  body('first_name').notEmpty().withMessage('الاسم الأول مطلوب'),
  body('last_name').notEmpty().withMessage('الاسم الأخير مطلوب'),
  body('email').isEmail().withMessage('البريد الإلكتروني غير صحيح'),
  body('password').isLength({ min: 8 }).withMessage('كلمة المرور يجب أن تكون 8 أحرف على الأقل'),
  body('phone').matches(/^(010|011|012|015)\d{8}$/).withMessage('رقم الهاتف غير صحيح')
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ message: errors.array()[0].msg });
  }

  const { first_name, last_name, email, password, phone } = req.body;
  const db = getDb();

  try {
    // التحقق من عدم وجود البريد
    const existingUser = await db.get('SELECT id FROM users WHERE email = ?', email);
    if (existingUser) {
      return res.status(400).json({ message: 'Email already exists' });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const result = await db.run(
      'INSERT INTO users (first_name, last_name, email, password, phone, role) VALUES (?, ?, ?, ?, ?, ?)',
      [first_name, last_name, email, hashedPassword, phone, 'user']
    );

    const { accessToken, refreshToken } = generateTokens(result.lastID);

    // حفظ refresh token
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 30);
    await db.run(
      'INSERT INTO refresh_tokens (user_id, token, expires_at) VALUES (?, ?, ?)',
      [result.lastID, refreshToken, expiresAt.toISOString()]
    );

    res.status(201).json({
      token: accessToken,
      refresh_token: refreshToken,
      user: {
        id: result.lastID,
        name: `${first_name} ${last_name}`,
        email,
        phone,
        role: 'user'
      }
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
});

// تجديد التوكن
router.post('/refresh', async (req, res) => {
  const { refresh_token } = req.body;
  
  if (!refresh_token) {
    return res.status(400).json({ message: 'Refresh token required' });
  }

  const db = getDb();

  try {
    const tokenRecord = await db.get('SELECT * FROM refresh_tokens WHERE token = ?', refresh_token);
    
    if (!tokenRecord) {
      return res.status(403).json({ message: 'Invalid refresh token' });
    }

    if (new Date(tokenRecord.expires_at) < new Date()) {
      await db.run('DELETE FROM refresh_tokens WHERE token = ?', refresh_token);
      return res.status(403).json({ message: 'Refresh token expired' });
    }

    const decoded = jwt.verify(refresh_token, process.env.JWT_REFRESH_SECRET);
    const { accessToken, refreshToken: newRefreshToken } = generateTokens(decoded.userId);

    // حذف الـ refresh token القديم وإضافة الجديد
    await db.run('DELETE FROM refresh_tokens WHERE token = ?', refresh_token);
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 30);
    await db.run(
      'INSERT INTO refresh_tokens (user_id, token, expires_at) VALUES (?, ?, ?)',
      [decoded.userId, newRefreshToken, expiresAt.toISOString()]
    );

    res.json({ token: accessToken, refresh_token: newRefreshToken });
  } catch (error) {
    res.status(403).json({ message: 'Invalid refresh token' });
  }
});

// تسجيل الخروج
router.post('/logout', async (req, res) => {
  const { refresh_token } = req.body;
  if (refresh_token) {
    const db = getDb();
    await db.run('DELETE FROM refresh_tokens WHERE token = ?', refresh_token);
  }
  res.json({ message: 'Logged out successfully' });
});

module.exports = router;