require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const path = require('path');
const { initializeDatabase } = require('./database');

// استيراد المسارات
const authRoutes = require('./routes/auth');
const initiativesRoutes = require('./routes/initiatives');
const registrationsRoutes = require('./routes/registrations');

const app = express();
const PORT = process.env.PORT || 5000;

// إعدادات الأمان
app.use(helmet({
  crossOriginResourcePolicy: { policy: "cross-origin" }
}));

// إعدادات CORS
const corsOptions = {
  origin: process.env.CORS_ORIGIN ? process.env.CORS_ORIGIN.split(',') : ['http://localhost:5500', 'http://127.0.0.1:5500'],
  credentials: true,
  optionsSuccessStatus: 200
};
app.use(cors(corsOptions));

// تحديد معدل الطلبات
const limiter = rateLimit({
  windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS) || 15 * 60 * 1000,
  max: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS) || 100,
  message: { message: 'Too many requests, please try again later.' }
});
app.use('/api/', limiter);

// Middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// مسارات API
app.use('/api/auth', authRoutes);
app.use('/api/initiatives', initiativesRoutes);
app.use('/api/registrations', registrationsRoutes);

// مسار الصحة
app.get('/health', (req, res) => {
  res.json({ status: 'OK', timestamp: new Date().toISOString() });
});

// معالجة الأخطاء العامة
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({ message: 'Something went wrong!' });
});

// تشغيل الخادم
async function startServer() {
  try {
    await initializeDatabase();
    
    app.listen(PORT, () => {
      console.log(`
      ╔════════════════════════════════════════╗
      ║   🚀 Server is running!                ║
      ║   📡 Port: ${PORT}                        ║
      ║   🔗 API: http://localhost:${PORT}/api     ║
      ║   💾 Database: SQLite                  ║
      ╚════════════════════════════════════════╝
      `);
    });
  } catch (error) {
    console.error('Failed to start server:', error);
    process.exit(1);
  }
}

startServer();