const express = require('express');
const { body, query, validationResult } = require('express-validator');
const { getDb } = require('../database');
const { authenticateToken, authorizeAdmin } = require('../middleware/auth');

const router = express.Router();

// الحصول على جميع المبادرات
router.get('/', async (req, res) => {
  const { search, status, ministry_id } = req.query;
  const db = getDb();
  
  let query = `
    SELECT i.*, m.name_ar as ministry_name, m.color 
    FROM initiatives i
    LEFT JOIN ministries m ON i.ministry_id = m.id
    WHERE 1=1
  `;
  const params = [];

  if (search) {
    query += ` AND (i.title_ar LIKE ? OR i.description_ar LIKE ?)`;
    params.push(`%${search}%`, `%${search}%`);
  }
  if (status) {
    query += ` AND i.status = ?`;
    params.push(status);
  }
  if (ministry_id) {
    query += ` AND i.ministry_id = ?`;
    params.push(ministry_id);
  }

  query += ` ORDER BY i.created_at DESC`;

  try {
    const initiatives = await db.all(query, params);
    res.json(initiatives);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
});

// الحصول على مبادرة محددة
router.get('/:id', async (req, res) => {
  const db = getDb();
  
  try {
    const initiative = await db.get(
      `SELECT i.*, m.name_ar as ministry_name, m.color, m.description as ministry_description
       FROM initiatives i
       LEFT JOIN ministries m ON i.ministry_id = m.id
       WHERE i.id = ?`,
      req.params.id
    );
    
    if (!initiative) {
      return res.status(404).json({ message: 'Initiative not found' });
    }
    
    res.json(initiative);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
});

// إضافة مبادرة جديدة (Admin only)
router.post('/', authenticateToken, authorizeAdmin, [
  body('title_ar').notEmpty().withMessage('عنوان المبادرة مطلوب'),
  body('ministry_id').isInt().withMessage('معرّف الوزارة مطلوب')
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ message: errors.array()[0].msg });
  }

  const { ministry_id, title_ar, description_ar, deadline, seats, duration, min_age, max_age, requirements, benefits } = req.body;
  const db = getDb();

  try {
    const result = await db.run(
      `INSERT INTO initiatives (ministry_id, title_ar, description_ar, deadline, seats, duration, min_age, max_age, requirements, benefits)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [ministry_id, title_ar, description_ar, deadline, seats, duration, min_age, max_age, requirements, benefits]
    );
    
    res.status(201).json({ id: result.lastID, message: 'Initiative created successfully' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
});

// تحديث مبادرة (Admin only)
router.put('/:id', authenticateToken, authorizeAdmin, async (req, res) => {
  const db = getDb();
  const { title_ar, description_ar, deadline, seats, status } = req.body;

  try {
    await db.run(
      `UPDATE initiatives 
       SET title_ar = ?, description_ar = ?, deadline = ?, seats = ?, status = ?, updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [title_ar, description_ar, deadline, seats, status, req.params.id]
    );
    
    res.json({ message: 'Initiative updated successfully' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
});

// حذف مبادرة (Admin only)
router.delete('/:id', authenticateToken, authorizeAdmin, async (req, res) => {
  const db = getDb();

  try {
    await db.run('DELETE FROM initiatives WHERE id = ?', req.params.id);
    res.json({ message: 'Initiative deleted successfully' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
});

module.exports = router;