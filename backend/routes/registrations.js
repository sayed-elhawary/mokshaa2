const express = require('express');
const { body, validationResult } = require('express-validator');
const { getDb } = require('../database');
const { authenticateToken } = require('../middleware/auth');

const router = express.Router();

// تقديم طلب تسجيل جديد
router.post('/', authenticateToken, [
  body('registration_type').notEmpty().withMessage('نوع التسجيل مطلوب'),
  body('full_name').notEmpty().withMessage('الاسم الكامل مطلوب'),
  body('email').isEmail().withMessage('البريد الإلكتروني غير صحيح'),
  body('phone').matches(/^(010|011|012|015)\d{8}$/).withMessage('رقم الهاتف غير صحيح')
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ message: errors.array()[0].msg });
  }

  const { registration_type, item_id, full_name, email, phone, governorate, education, motivation } = req.body;
  const db = getDb();

  // إنشاء رقم مرجعي فريد
  const referenceNumber = `REG-${Date.now()}-${Math.random().toString(36).substring(2, 8).toUpperCase()}`;

  try {
    const result = await db.run(
      `INSERT INTO registrations (user_id, registration_type, item_id, full_name, email, phone, governorate, education, motivation, reference_number)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [req.user.id, registration_type, item_id, full_name, email, phone, governorate, education, motivation, referenceNumber]
    );

    res.status(201).json({ 
      message: 'Registration submitted successfully',
      reference_number: referenceNumber,
      id: result.lastID
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
});

// الحصول على طلبات تسجيل المستخدم الحالي
router.get('/my', authenticateToken, async (req, res) => {
  const db = getDb();

  try {
    const registrations = await db.all(
      'SELECT * FROM registrations WHERE user_id = ? ORDER BY created_at DESC',
      req.user.id
    );
    res.json(registrations);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
});

// الحصول على جميع طلبات التسجيل (Admin only)
router.get('/all', authenticateToken, async (req, res) => {
  if (req.user.role !== 'admin') {
    return res.status(403).json({ message: 'Admin access required' });
  }

  const db = getDb();

  try {
    const registrations = await db.all(
      `SELECT r.*, u.email as user_email, u.first_name, u.last_name
       FROM registrations r
       LEFT JOIN users u ON r.user_id = u.id
       ORDER BY r.created_at DESC`
    );
    res.json(registrations);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
});

// تحديث حالة طلب التسجيل (Admin only)
router.patch('/:id/status', authenticateToken, async (req, res) => {
  if (req.user.role !== 'admin') {
    return res.status(403).json({ message: 'Admin access required' });
  }

  const { status } = req.body;
  const db = getDb();

  try {
    await db.run(
      'UPDATE registrations SET status = ? WHERE id = ?',
      [status, req.params.id]
    );
    res.json({ message: 'Status updated successfully' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
});

module.exports = router;