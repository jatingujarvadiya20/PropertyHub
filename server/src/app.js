'use strict';

const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const compression = require('compression');
const morgan = require('morgan');
const cookieParser = require('cookie-parser');
const hpp = require('hpp');
const path = require('path');
const env = require('./config/env');
const sanitize = require('./middleware/sanitize');
const { errorHandler, notFoundHandler } = require('./middleware/error');
const { globalLimiter } = require('./middleware/rateLimit');
const siteMaintenance = require('./middleware/siteMaintenance');
const { webhook } = require('./controllers/payment.controller');
const logger = require('./utils/logger');

const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');


const allowedOrigins = new Set(
  [
    env.clientUrl,
    'https://propertyhub-ipx7.onrender.com',
    'http://localhost:5173',
    'http://127.0.0.1:5173',
    'http://localhost:4173',
    'http://localhost:3000'
  ].filter(Boolean)
);


app.use(
  helmet({
    contentSecurityPolicy: false,
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    crossOriginEmbedderPolicy: false,
  })
);
app.use(
  cors({
    origin(origin, cb) {
      if (!origin || allowedOrigins.has(origin)) return cb(null, true);
      return cb(new Error(`Origin ${origin} is not allowed by CORS`));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  })
);
app.use(compression());
if (!env.isProd) app.use(morgan('dev'));

// Razorpay webhook needs the raw body for signature verification.
app.post('/api/payments/webhook', express.raw({ type: 'application/json', limit: '1mb' }), webhook);

app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true, limit: '2mb' }));
app.use(cookieParser());
app.use(hpp());
app.use(sanitize);
app.use(globalLimiter);
app.use(siteMaintenance);

app.use('/uploads', express.static(env.uploadDir, { maxAge: '7d', fallthrough: true }));

app.get('/api/health', (req, res) => {
  const mongoose = require('mongoose');
  res.json({
    success: true,
    name: 'PropertyHub API',
    status: mongoose.connection.readyState === 1 ? 'healthy' : 'degraded',
    database: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected',
    integrations: env.integrations,
    environment: env.nodeEnv,
    timestamp: new Date().toISOString(),
  });
});

// Browser Maps key is delivered at runtime so the On/Off switch does not have
// to edit client/.env (which would restart Vite and reload the page).
app.get('/api/config/maps', (req, res) => {
  res.set('Cache-Control', 'no-store');
  res.json({
    success: true,
    data: { enabled: Boolean(env.mapsApiKey), key: env.mapsApiKey || '' },
  });
});

app.use('/api/auth', require('./routes/auth.routes'));
app.use('/api/users', require('./routes/user.routes'));
app.use('/api/properties', require('./routes/property.routes'));
app.use('/api/pg', require('./routes/pg.routes'));
app.use('/api/favorites', require('./routes/favorite.routes'));
app.use('/api/inquiries', require('./routes/inquiry.routes'));
app.use('/api/appointments', require('./routes/appointment.routes'));
app.use('/api/applications', require('./routes/application.routes'));
app.use('/api/agreements', require('./routes/agreement.routes'));
app.use('/api/rentals', require('./routes/rental.routes'));
app.use('/api/payments', require('./routes/payment.routes'));
app.use('/api/maintenance', require('./routes/maintenance.routes'));
app.use('/api/conversations', require('./routes/conversation.routes'));
app.use('/api/notifications', require('./routes/notification.routes'));
app.use('/api/reviews', require('./routes/review.routes'));
app.use('/api/uploads', require('./routes/upload.routes'));
app.use('/api/ai', require('./routes/ai.routes'));
app.use('/api/dashboard', require('./routes/dashboard.routes'));
app.use('/api/reports', require('./routes/report.routes'));
app.use('/api/admin', require('./routes/admin.routes'));

if (env.isProd) {
  const clientDist = path.resolve(__dirname, '../../client/dist');
  app.use(express.static(clientDist));
  app.get(/^\/(?!api|uploads).*/, (req, res) => res.sendFile(path.join(clientDist, 'index.html')));
}

app.use(notFoundHandler);
app.use(errorHandler);

module.exports = app;
