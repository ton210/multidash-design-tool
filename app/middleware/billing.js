// ========================================
// BILLING ENFORCEMENT MIDDLEWARE
// ========================================

import { prisma } from '../../prisma/db.js';

// ========================================
// USAGE TRACKING MIDDLEWARE
// ========================================

export const trackUsage = (feature, quantity = 1, unit = 'count') => {
  return async (req, res, next) => {
    try {
      // Skip tracking for development stores
      if (process.env.NODE_ENV === 'development') {
        return next();
      }
      
      if (!req.shopId) {
        return next();
      }
      
      // Get active subscription
      const subscription = await prisma.subscription.findFirst({
        where: {
          shopId: req.shopId,
          isActive: true
        }
      });
      
      if (subscription) {
        // Get current billing period
        const billingPeriod = new Date();
        billingPeriod.setDate(1); // First day of current month
        billingPeriod.setHours(0, 0, 0, 0);
        
        // Record usage
        await prisma.usageRecord.create({
          data: {
            subscriptionId: subscription.id,
            feature,
            quantity,
            unit,
            billingPeriod,
            metadata: {
              endpoint: req.path,
              method: req.method,
              userAgent: req.get('User-Agent'),
              ip: req.ip
            }
          }
        });
      }
      
      next();
    } catch (error) {
      console.error('Usage tracking error:', error);
      // Don't block request if tracking fails
      next();
    }
  };
};

// ========================================
// BILLING ENFORCEMENT MIDDLEWARE
// ========================================

export const enforceLimit = (feature, errorMessage = null) => {
  return async (req, res, next) => {
    try {
      if (!req.shopId) {
        return res.status(401).json({ 
          error: 'Authentication required',
          billingRequired: true 
        });
      }
      
      // Get active subscription
      const subscription = await prisma.subscription.findFirst({
        where: {
          shopId: req.shopId,
          isActive: true
        }
      });
      
      if (!subscription) {
        return res.status(402).json({
          error: errorMessage || 'Active subscription required',
          billingRequired: true,
          billingUrl: `/billing?shop=${req.session?.shop}`
        });
      }
      
      // Check feature limits
      const limits = subscription.limits;
      const billingPeriod = new Date();
      billingPeriod.setDate(1);
      billingPeriod.setHours(0, 0, 0, 0);
      
      // Get current usage
      const usage = await prisma.usageRecord.aggregate({
        where: {
          subscriptionId: subscription.id,
          feature,
          billingPeriod: {
            gte: billingPeriod
          }
        },
        _sum: {
          quantity: true
        }
      });
      
      const currentUsage = usage._sum.quantity || 0;
      
      // Check specific limits
      let limitExceeded = false;
      let limitMessage = '';
      
      switch (feature) {
        case 'design_creation':
          const monthlyLimit = limits.designs_per_month;
          if (monthlyLimit > 0 && currentUsage >= monthlyLimit) {
            limitExceeded = true;
            limitMessage = `Monthly design limit reached (${currentUsage}/${monthlyLimit}). Upgrade your plan to create more designs.`;
          }
          break;
          
        case 'api_access':
          if (!limits.api_access) {
            limitExceeded = true;
            limitMessage = 'API access not included in your current plan. Please upgrade to Professional or Enterprise.';
          }
          break;
          
        case 'premium_templates':
          if (limits.templates !== 'premium' && limits.templates !== 'custom') {
            limitExceeded = true;
            limitMessage = 'Premium templates not included in your current plan.';
          }
          break;
          
        case 'collaboration':
          if (!limits.collaboration) {
            limitExceeded = true;
            limitMessage = 'Multi-user collaboration not included in your current plan.';
          }
          break;
      }
      
      if (limitExceeded) {
        return res.status(402).json({
          error: errorMessage || limitMessage,
          limitExceeded: true,
          currentUsage,
          feature,
          planType: subscription.planType,
          upgradeUrl: `/billing?shop=${req.session?.shop}&upgrade=true`
        });
      }
      
      // Add subscription info to request
      req.subscription = subscription;
      req.currentUsage = currentUsage;
      
      next();
      
    } catch (error) {
      console.error('Billing enforcement error:', error);
      res.status(500).json({ 
        error: 'Failed to check billing limits',
        message: error.message 
      });
    }
  };
};

// ========================================
// BILLING STATUS MIDDLEWARE
// ========================================

export const requireActiveBilling = async (req, res, next) => {
  try {
    if (!req.shopId) {
      return res.status(401).json({ error: 'Authentication required' });
    }
    
    // Skip for development
    if (process.env.NODE_ENV === 'development') {
      return next();
    }
    
    // Check for active subscription
    const subscription = await prisma.subscription.findFirst({
      where: {
        shopId: req.shopId,
        isActive: true,
        status: 'active',
        currentPeriodEnd: {
          gte: new Date()
        }
      }
    });
    
    if (!subscription) {
      return res.status(402).json({
        error: 'Active subscription required',
        billingRequired: true,
        billingUrl: `/billing?shop=${req.session?.shop}`
      });
    }
    
    req.subscription = subscription;
    next();
    
  } catch (error) {
    console.error('Billing status check error:', error);
    res.status(500).json({ error: 'Failed to check billing status' });
  }
};

// ========================================
// USAGE HELPERS
// ========================================

export const usageHelpers = {
  // Get current month usage for a feature
  async getCurrentUsage(shopId, feature) {
    const billingPeriod = new Date();
    billingPeriod.setDate(1);
    billingPeriod.setHours(0, 0, 0, 0);
    
    const subscription = await prisma.subscription.findFirst({
      where: { shopId, isActive: true }
    });
    
    if (!subscription) return { usage: 0, limit: 0 };
    
    const usage = await prisma.usageRecord.aggregate({
      where: {
        subscriptionId: subscription.id,
        feature,
        billingPeriod: { gte: billingPeriod }
      },
      _sum: { quantity: true }
    });
    
    const currentUsage = usage._sum.quantity || 0;
    const limit = subscription.limits[`${feature}_limit`] || subscription.limits.designs_per_month || -1;
    
    return {
      usage: currentUsage,
      limit,
      remaining: limit > 0 ? Math.max(0, limit - currentUsage) : -1,
      percentage: limit > 0 ? Math.round((currentUsage / limit) * 100) : 0
    };
  },
  
  // Record usage event
  async recordUsage(shopId, feature, quantity = 1, metadata = {}) {
    try {
      const subscription = await prisma.subscription.findFirst({
        where: { shopId, isActive: true }
      });
      
      if (!subscription) return false;
      
      const billingPeriod = new Date();
      billingPeriod.setDate(1);
      billingPeriod.setHours(0, 0, 0, 0);
      
      await prisma.usageRecord.create({
        data: {
          subscriptionId: subscription.id,
          feature,
          quantity,
          billingPeriod,
          metadata
        }
      });
      
      return true;
    } catch (error) {
      console.error('Record usage error:', error);
      return false;
    }
  },
  
  // Check if feature is allowed
  async checkFeatureAccess(shopId, feature) {
    try {
      const subscription = await prisma.subscription.findFirst({
        where: { shopId, isActive: true }
      });
      
      if (!subscription) {
        return { allowed: false, reason: 'No active subscription' };
      }
      
      const limits = subscription.limits;
      const features = subscription.features || [];
      
      // Check feature availability
      if (features.includes(feature)) {
        return { allowed: true };
      }
      
      // Check specific feature flags
      switch (feature) {
        case 'api_access':
          return {
            allowed: limits.api_access === true,
            reason: limits.api_access ? null : 'API access not included in plan'
          };
          
        case 'premium_templates':
          return {
            allowed: limits.templates === 'premium' || limits.templates === 'custom',
            reason: limits.templates === 'standard' ? 'Premium templates require upgrade' : null
          };
          
        case 'collaboration':
          return {
            allowed: limits.collaboration === true,
            reason: limits.collaboration ? null : 'Collaboration requires Professional or Enterprise plan'
          };
          
        case 'white_label':
          return {
            allowed: limits.white_label === true,
            reason: limits.white_label ? null : 'White label option requires Enterprise plan'
          };
          
        default:
          return { allowed: true };
      }
    } catch (error) {
      console.error('Check feature access error:', error);
      return { allowed: false, reason: 'Error checking feature access' };
    }
  }
};