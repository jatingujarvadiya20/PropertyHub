'use strict';

const AuditLog = require('../models/AuditLog');
const logger = require('./logger');

async function audit(req, { action, entity, entityId, description, meta, status = 'success' }) {
  try {
    await AuditLog.create({
      actor: req?.user?._id,
      actorRole: req?.user?.role,
      action,
      entity,
      entityId,
      description,
      meta,
      status,
      ip: req?.ip,
      userAgent: req?.headers?.['user-agent'],
    });
  } catch (err) {
    logger.error('Audit log failed', err.message);
  }
}

module.exports = audit;
