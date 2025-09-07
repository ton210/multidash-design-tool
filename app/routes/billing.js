// ========================================
// BILLING ROUTES - SHOPIFY APP SUBSCRIPTIONS
// ========================================

import express from 'express';
import { prisma } from '../../prisma/db.js';
import { authenticate } from '../middleware/auth.js';

const router = express.Router();

// ========================================
// BILLING PLANS CONFIGURATION
// ========================================

const BILLING_PLANS = {
  starter: {
    name: 'Starter Plan',
    description: 'Perfect for small businesses getting started with custom designs',
    price: 9.99,
    currency: 'USD',
    interval: 'EVERY_30_DAYS',
    features: [
      'Up to 50 designs per month',
      'Basic design tools',
      'Mobile responsive editor', 
      '2 GB cloud storage',
      'Email support',
      'Standard templates'
    ],
    limits: {
      designs_per_month: 50,
      storage_gb: 2,
      templates: 'standard',
      support: 'email'
    },
    trial_days: 7
  },
  
  professional: {
    name: 'Professional Plan',
    description: 'Advanced features for growing businesses and agencies',
    price: 29.99,
    currency: 'USD', 
    interval: 'EVERY_30_DAYS',
    features: [
      'Unlimited designs',
      'Advanced design tools & effects',
      'Bulk pricing & volume discounts',
      'Layer management',
      'Custom templates',
      '10 GB cloud storage',
      'Priority support',
      'Analytics dashboard',
      'API access'
    ],
    limits: {
      designs_per_month: -1, // unlimited
      storage_gb: 10,
      templates: 'premium',
      support: 'priority',
      api_access: true
    },
    trial_days: 14,
    popular: true
  },
  
  enterprise: {
    name: 'Enterprise Plan',
    description: 'Complete solution for large businesses with custom requirements',
    price: 99.99,
    currency: 'USD',
    interval: 'EVERY_30_DAYS', 
    features: [
      'Unlimited everything',
      'White-label option',
      'Custom integrations',
      'Advanced analytics',
      'Unlimited storage',
      'Dedicated support',
      'Custom templates creation',
      'Multi-user collaboration',
      'Custom branding',
      'Priority feature requests'
    ],
    limits: {
      designs_per_month: -1,
      storage_gb: -1, // unlimited
      templates: 'custom',
      support: 'dedicated',
      api_access: true,
      white_label: true,
      collaboration: true
    },
    trial_days: 14
  }
};

// ========================================
// BILLING ROUTES
// ========================================

// Get billing plans
router.get('/plans', async (req, res) => {
  try {
    res.json({
      success: true,
      plans: Object.entries(BILLING_PLANS).map(([key, plan]) => ({
        id: key,
        ...plan
      }))
    });
  } catch (error) {
    console.error('Get plans error:', error);
    res.status(500).json({ error: 'Failed to get billing plans' });
  }
});

// Billing page route  
router.get('/', authenticate.admin(false), async (req, res) => {
  try {
    const { session, admin } = req;
    
    // Check current subscription status
    const shop = await prisma.shop.findFirst({
      where: { domain: session.shop },
      include: { 
        subscription: {
          where: { isActive: true }
        }
      }
    });
    
    // Get current subscription from Shopify
    const subscriptionQuery = await admin.graphql(`
      query getCurrentSubscription {
        currentAppInstallation {
          id
          activeSubscriptions {
            id
            name
            status
            createdAt
            currentPeriodEnd
            lineItems {
              id
              plan {
                pricingDetails {
                  __typename
                  ... on AppRecurringPricing {
                    price {
                      amount
                      currencyCode
                    }
                    interval
                  }
                }
              }
            }
          }
        }
      }
    `);
    
    const subscriptionData = await subscriptionQuery.json();
    const activeSubscriptions = subscriptionData.data.currentAppInstallation?.activeSubscriptions || [];
    
    res.send(generateBillingPageHTML(BILLING_PLANS, activeSubscriptions[0], shop));
  } catch (error) {
    console.error('Billing page error:', error);
    res.status(500).send('Error loading billing page');
  }
});

// Create subscription
router.post('/subscribe/:planId', authenticate.admin(false), async (req, res) => {
  try {
    const { planId } = req.params;
    const { admin, session } = req;
    
    if (!BILLING_PLANS[planId]) {
      return res.status(400).json({ error: 'Invalid plan ID' });
    }
    
    const plan = BILLING_PLANS[planId];
    
    // Create App Subscription via GraphQL
    const subscriptionMutation = await admin.graphql(`
      mutation createSubscription($name: String!, $lineItems: [AppSubscriptionLineItemInput!]!, $returnUrl: URL!, $test: Boolean, $trialDays: Int) {
        appSubscriptionCreate(
          name: $name
          lineItems: $lineItems
          returnUrl: $returnUrl
          test: $test
          trialDays: $trialDays
        ) {
          userErrors {
            field
            message
          }
          confirmationUrl
          appSubscription {
            id
            status
          }
        }
      }
    `, {
      variables: {
        name: plan.name,
        returnUrl: `${process.env.SHOPIFY_APP_URL}/billing/callback?shop=${session.shop}`,
        test: process.env.NODE_ENV !== 'production',
        trialDays: plan.trial_days,
        lineItems: [
          {
            plan: {
              appRecurringPricingDetails: {
                price: { amount: plan.price, currencyCode: plan.currency },
                interval: plan.interval
              }
            }
          }
        ]
      }
    });
    
    const mutationData = await subscriptionMutation.json();
    
    if (mutationData.data.appSubscriptionCreate.userErrors.length > 0) {
      throw new Error(mutationData.data.appSubscriptionCreate.userErrors[0].message);
    }
    
    const subscription = mutationData.data.appSubscriptionCreate.appSubscription;
    const confirmationUrl = mutationData.data.appSubscriptionCreate.confirmationUrl;
    
    // Store pending subscription
    await prisma.subscription.create({
      data: {
        shopId: req.shopId,
        shopifySubscriptionId: BigInt(subscription.id.replace('gid://shopify/AppSubscription/', '')),
        name: plan.name,
        planType: planId,
        status: 'pending',
        billingInterval: plan.interval.toLowerCase(),
        price: plan.price,
        currency: plan.currency,
        limits: plan.limits,
        features: plan.features,
        isActive: false
      }
    });
    
    res.json({
      success: true,
      confirmationUrl,
      subscriptionId: subscription.id
    });
    
  } catch (error) {
    console.error('Create subscription error:', error);
    res.status(500).json({ error: 'Failed to create subscription', message: error.message });
  }
});

// Billing callback after subscription confirmation
router.get('/callback', authenticate.admin(false), async (req, res) => {
  try {
    const { session, admin } = req;
    const { charge_id } = req.query;
    
    if (charge_id) {
      // Get subscription details
      const subscriptionQuery = await admin.graphql(`
        query getSubscription($id: ID!) {
          node(id: $id) {
            ... on AppSubscription {
              id
              name
              status
              createdAt
              currentPeriodEnd
              lineItems {
                id
                plan {
                  pricingDetails {
                    __typename
                    ... on AppRecurringPricing {
                      price {
                        amount
                        currencyCode
                      }
                      interval
                    }
                  }
                }
              }
            }
          }
        }
      `, {
        variables: {
          id: `gid://shopify/AppSubscription/${charge_id}`
        }
      });
      
      const subscriptionData = await subscriptionQuery.json();
      const subscription = subscriptionData.data.node;
      
      if (subscription && subscription.status === 'ACTIVE') {
        // Update subscription status
        await prisma.subscription.updateMany({
          where: {
            shopId: req.shopId,
            shopifySubscriptionId: BigInt(charge_id)
          },
          data: {
            status: 'active',
            isActive: true,
            activatedAt: new Date(),
            currentPeriodEnd: new Date(subscription.currentPeriodEnd)
          }
        });
        
        // Log successful activation
        await prisma.appLog.create({
          data: {
            shopId: req.shopId,
            level: 'info',
            message: `Subscription activated: ${subscription.name}`,
            context: {
              subscriptionId: charge_id,
              planName: subscription.name
            }
          }
        });
      }
    }
    
    // Redirect to main app
    res.redirect(`/?shop=${session.shop}&billing=success`);
    
  } catch (error) {
    console.error('Billing callback error:', error);
    res.redirect(`/?shop=${req.query.shop}&billing=error`);
  }
});

// Cancel subscription
router.post('/cancel', authenticate.admin(), async (req, res) => {
  try {
    const { admin, session } = req;
    
    // Get current subscription
    const subscription = await prisma.subscription.findFirst({
      where: {
        shopId: req.shopId,
        isActive: true
      }
    });
    
    if (!subscription) {
      return res.status(404).json({ error: 'No active subscription found' });
    }
    
    // Cancel via Shopify GraphQL
    const cancelMutation = await admin.graphql(`
      mutation cancelSubscription($id: ID!) {
        appSubscriptionCancel(id: $id) {
          userErrors {
            field
            message
          }
          appSubscription {
            id
            status
          }
        }
      }
    `, {
      variables: {
        id: `gid://shopify/AppSubscription/${subscription.shopifySubscriptionId}`
      }
    });
    
    const mutationData = await cancelMutation.json();
    
    if (mutationData.data.appSubscriptionCancel.userErrors.length > 0) {
      throw new Error(mutationData.data.appSubscriptionCancel.userErrors[0].message);
    }
    
    // Update subscription status
    await prisma.subscription.update({
      where: { id: subscription.id },
      data: {
        status: 'cancelled',
        isActive: false,
        cancelledAt: new Date()
      }
    });
    
    res.json({ success: true, message: 'Subscription cancelled successfully' });
    
  } catch (error) {
    console.error('Cancel subscription error:', error);
    res.status(500).json({ error: 'Failed to cancel subscription', message: error.message });
  }
});

// Get current billing status
router.get('/status', authenticate.admin(false), async (req, res) => {
  try {
    const subscription = await prisma.subscription.findFirst({
      where: {
        shopId: req.shopId,
        isActive: true
      }
    });
    
    // Get usage statistics
    const usage = await prisma.analytics.findFirst({
      where: {
        shopId: req.shopId,
        date: {
          gte: new Date(new Date().getFullYear(), new Date().getMonth(), 1)
        }
      }
    });
    
    res.json({
      success: true,
      subscription: subscription ? {
        planType: subscription.planType,
        status: subscription.status,
        currentPeriodEnd: subscription.currentPeriodEnd,
        limits: subscription.limits,
        features: subscription.features
      } : null,
      usage: usage ? {
        designsCreated: usage.designsCreated,
        revenue: usage.revenue,
        storageUsed: '1.2 GB' // Calculate actual storage
      } : null
    });
    
  } catch (error) {
    console.error('Get billing status error:', error);
    res.status(500).json({ error: 'Failed to get billing status' });
  }
});

// Usage tracking endpoint
router.post('/track-usage', authenticate.admin(), async (req, res) => {
  try {
    const { event, metadata = {} } = req.body;
    
    // Record usage event
    await prisma.appLog.create({
      data: {
        shopId: req.shopId,
        level: 'info',
        message: `Usage tracked: ${event}`,
        context: {
          event,
          metadata,
          timestamp: new Date().toISOString()
        }
      }
    });
    
    // Update analytics for current month
    const today = new Date();
    const monthStart = new Date(today.getFullYear(), today.getMonth(), 1);
    
    const updateData = {};
    
    switch (event) {
      case 'design_created':
        updateData.designsCreated = { increment: 1 };
        break;
      case 'design_saved':
        updateData.designsCompleted = { increment: 1 };
        break;
      case 'template_used':
        updateData.templatesUsed = { increment: 1 };
        break;
    }
    
    if (Object.keys(updateData).length > 0) {
      await prisma.analytics.upsert({
        where: {
          shopId_date: {
            shopId: req.shopId,
            date: monthStart
          }
        },
        create: {
          shopId: req.shopId,
          date: monthStart,
          ...updateData
        },
        update: updateData
      });
    }
    
    res.json({ success: true });
    
  } catch (error) {
    console.error('Track usage error:', error);
    res.status(500).json({ error: 'Failed to track usage' });
  }
});

// Check usage limits
router.get('/check-limits/:feature', authenticate.admin(), async (req, res) => {
  try {
    const { feature } = req.params;
    
    // Get current subscription
    const subscription = await prisma.subscription.findFirst({
      where: {
        shopId: req.shopId,
        isActive: true
      }
    });
    
    if (!subscription) {
      return res.json({
        allowed: false,
        reason: 'No active subscription',
        upgradeRequired: true
      });
    }
    
    const limits = subscription.limits;
    
    // Get current usage
    const today = new Date();
    const monthStart = new Date(today.getFullYear(), today.getMonth(), 1);
    
    const usage = await prisma.analytics.findFirst({
      where: {
        shopId: req.shopId,
        date: monthStart
      }
    });
    
    // Check specific feature limits
    let allowed = true;
    let reason = '';
    let current = 0;
    let limit = -1;
    
    switch (feature) {
      case 'design_creation':
        limit = limits.designs_per_month;
        current = usage?.designsCreated || 0;
        if (limit > 0 && current >= limit) {
          allowed = false;
          reason = `Monthly design limit reached (${current}/${limit})`;
        }
        break;
        
      case 'api_access':
        allowed = limits.api_access === true;
        if (!allowed) {
          reason = 'API access not included in current plan';
        }
        break;
        
      case 'premium_templates':
        allowed = limits.templates === 'premium' || limits.templates === 'custom';
        if (!allowed) {
          reason = 'Premium templates not included in current plan';
        }
        break;
        
      case 'collaboration':
        allowed = limits.collaboration === true;
        if (!allowed) {
          reason = 'Multi-user collaboration not included in current plan';
        }
        break;
    }
    
    res.json({
      allowed,
      reason,
      current,
      limit,
      subscription: {
        planType: subscription.planType,
        status: subscription.status
      }
    });
    
  } catch (error) {
    console.error('Check limits error:', error);
    res.status(500).json({ error: 'Failed to check usage limits' });
  }
});

// Upgrade subscription
router.post('/upgrade/:planId', authenticate.admin(), async (req, res) => {
  try {
    const { planId } = req.params;
    const { admin, session } = req;
    
    if (!BILLING_PLANS[planId]) {
      return res.status(400).json({ error: 'Invalid plan ID' });
    }
    
    const newPlan = BILLING_PLANS[planId];
    
    // Get current subscription
    const currentSubscription = await prisma.subscription.findFirst({
      where: {
        shopId: req.shopId,
        isActive: true
      }
    });
    
    if (currentSubscription) {
      // Cancel current subscription
      const cancelMutation = await admin.graphql(`
        mutation cancelSubscription($id: ID!) {
          appSubscriptionCancel(id: $id) {
            userErrors {
              field
              message
            }
            appSubscription {
              id
              status
            }
          }
        }
      `, {
        variables: {
          id: `gid://shopify/AppSubscription/${currentSubscription.shopifySubscriptionId}`
        }
      });
    }
    
    // Create new subscription
    const subscriptionMutation = await admin.graphql(`
      mutation createSubscription($name: String!, $lineItems: [AppSubscriptionLineItemInput!]!, $returnUrl: URL!, $test: Boolean) {
        appSubscriptionCreate(
          name: $name
          lineItems: $lineItems
          returnUrl: $returnUrl
          test: $test
        ) {
          userErrors {
            field
            message
          }
          confirmationUrl
          appSubscription {
            id
            status
          }
        }
      }
    `, {
      variables: {
        name: newPlan.name,
        returnUrl: `${process.env.SHOPIFY_APP_URL}/billing/callback?shop=${session.shop}`,
        test: process.env.NODE_ENV !== 'production',
        lineItems: [
          {
            plan: {
              appRecurringPricingDetails: {
                price: { amount: newPlan.price, currencyCode: newPlan.currency },
                interval: newPlan.interval
              }
            }
          }
        ]
      }
    });
    
    const mutationData = await subscriptionMutation.json();
    
    if (mutationData.data.appSubscriptionCreate.userErrors.length > 0) {
      throw new Error(mutationData.data.appSubscriptionCreate.userErrors[0].message);
    }
    
    const confirmationUrl = mutationData.data.appSubscriptionCreate.confirmationUrl;
    
    res.json({
      success: true,
      confirmationUrl,
      message: `Upgrading to ${newPlan.name}`
    });
    
  } catch (error) {
    console.error('Upgrade subscription error:', error);
    res.status(500).json({ error: 'Failed to upgrade subscription', message: error.message });
  }
});

// ========================================
// BILLING PAGE HTML GENERATOR
// ========================================

function generateBillingPageHTML(plans, currentSubscription, shop) {
  const currentPlan = currentSubscription ? 
    Object.entries(plans).find(([key, plan]) => plan.name === currentSubscription.name)?.[0] : 
    null;
  
  return `
    <!DOCTYPE html>
    <html lang="en">
    <head>
      <meta charset="UTF-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>Multidash Design Tool - Billing</title>
      <style>
        * { margin: 0; padding: 0; box-sizing: border-box; }
        body { 
          font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
          background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
          min-height: 100vh;
          padding: 2rem;
        }
        
        .container { max-width: 1200px; margin: 0 auto; }
        
        .header {
          text-align: center;
          color: white;
          margin-bottom: 3rem;
        }
        
        .header h1 {
          font-size: 3rem;
          font-weight: 800;
          margin-bottom: 1rem;
          text-shadow: 0 2px 4px rgba(0,0,0,0.3);
        }
        
        .header p {
          font-size: 1.2rem;
          opacity: 0.9;
          font-weight: 500;
        }
        
        .current-plan {
          background: rgba(255,255,255,0.1);
          backdrop-filter: blur(10px);
          border-radius: 16px;
          padding: 1.5rem;
          margin-bottom: 2rem;
          border: 1px solid rgba(255,255,255,0.2);
        }
        
        .plans-grid {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(350px, 1fr));
          gap: 2rem;
          margin-bottom: 3rem;
        }
        
        .plan-card {
          background: white;
          border-radius: 20px;
          padding: 2rem;
          box-shadow: 0 20px 40px rgba(0,0,0,0.1);
          transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
          position: relative;
          overflow: hidden;
        }
        
        .plan-card:hover {
          transform: translateY(-8px);
          box-shadow: 0 30px 60px rgba(0,0,0,0.15);
        }
        
        .plan-card.popular::before {
          content: 'Most Popular';
          position: absolute;
          top: 1rem;
          right: 1rem;
          background: linear-gradient(135deg, #ff6b6b, #ee5a24);
          color: white;
          padding: 0.5rem 1rem;
          border-radius: 20px;
          font-size: 0.8rem;
          font-weight: 700;
          text-transform: uppercase;
          letter-spacing: 0.5px;
        }
        
        .plan-card.current {
          border: 3px solid #10b981;
          background: linear-gradient(135deg, #ecfdf5, #f0fdf4);
        }
        
        .plan-header {
          text-align: center;
          margin-bottom: 2rem;
        }
        
        .plan-name {
          font-size: 1.8rem;
          font-weight: 700;
          color: #1f2937;
          margin-bottom: 0.5rem;
        }
        
        .plan-description {
          color: #6b7280;
          font-size: 1rem;
          line-height: 1.6;
        }
        
        .plan-price {
          text-align: center;
          margin-bottom: 2rem;
        }
        
        .price-amount {
          font-size: 3rem;
          font-weight: 800;
          color: #1e3a8a;
        }
        
        .price-period {
          color: #6b7280;
          font-size: 1rem;
          font-weight: 500;
        }
        
        .plan-features {
          margin-bottom: 2rem;
        }
        
        .plan-features ul {
          list-style: none;
          padding: 0;
        }
        
        .plan-features li {
          padding: 0.75rem 0;
          display: flex;
          align-items: center;
          color: #374151;
          font-weight: 500;
        }
        
        .plan-features li::before {
          content: '✓';
          color: #10b981;
          font-weight: bold;
          margin-right: 1rem;
          width: 20px;
        }
        
        .plan-button {
          width: 100%;
          background: linear-gradient(135deg, #1e3a8a, #3730a3);
          color: white;
          border: none;
          padding: 1rem 2rem;
          border-radius: 12px;
          font-size: 1.1rem;
          font-weight: 600;
          cursor: pointer;
          transition: all 0.3s ease;
          text-transform: uppercase;
          letter-spacing: 0.5px;
        }
        
        .plan-button:hover {
          background: linear-gradient(135deg, #1e40af, #3730a3);
          transform: translateY(-2px);
          box-shadow: 0 10px 25px rgba(30, 58, 138, 0.4);
        }
        
        .plan-button:disabled {
          background: #d1d5db;
          cursor: not-allowed;
          transform: none;
          box-shadow: none;
        }
        
        .plan-button.current-plan {
          background: linear-gradient(135deg, #10b981, #059669);
        }
        
        .billing-info {
          background: rgba(255,255,255,0.95);
          backdrop-filter: blur(10px);
          border-radius: 16px;
          padding: 2rem;
          text-align: center;
          color: #374151;
        }
        
        .billing-info h3 {
          margin-bottom: 1rem;
          color: #1f2937;
        }
        
        @media (max-width: 768px) {
          .plans-grid { grid-template-columns: 1fr; gap: 1rem; }
          .header h1 { font-size: 2rem; }
          .plan-card { padding: 1.5rem; }
        }
      </style>
    </head>
    <body>
      <div class="container">
        <div class="header">
          <h1>🎨 Choose Your Plan</h1>
          <p>Unlock the full potential of the Multidash Design Tool</p>
        </div>
        
        ${currentSubscription ? `
        <div class="current-plan">
          <h3 style="color: white; margin-bottom: 0.5rem;">Current Plan: ${currentSubscription.name}</h3>
          <p style="color: rgba(255,255,255,0.8);">Status: ${currentSubscription.status}</p>
        </div>
        ` : ''}
        
        <div class="plans-grid">
          ${Object.entries(plans).map(([key, plan]) => `
            <div class="plan-card ${plan.popular ? 'popular' : ''} ${currentPlan === key ? 'current' : ''}">
              <div class="plan-header">
                <h2 class="plan-name">${plan.name}</h2>
                <p class="plan-description">${plan.description}</p>
              </div>
              
              <div class="plan-price">
                <div class="price-amount">$${plan.price}</div>
                <div class="price-period">per month</div>
              </div>
              
              <div class="plan-features">
                <ul>
                  ${plan.features.map(feature => `<li>${feature}</li>`).join('')}
                </ul>
              </div>
              
              <button 
                class="plan-button ${currentPlan === key ? 'current-plan' : ''}"
                onclick="subscribeToPlan('${key}')"
                ${currentPlan === key ? 'disabled' : ''}
              >
                ${currentPlan === key ? 'Current Plan' : 
                  currentPlan ? 'Upgrade to This Plan' : 
                  plan.trial_days ? `Start ${plan.trial_days}-Day Free Trial` : 'Subscribe Now'}
              </button>
            </div>
          `).join('')}
        </div>
        
        <div class="billing-info">
          <h3>💳 Billing Information</h3>
          <p>• All plans include a free trial period</p>
          <p>• Cancel anytime, no long-term contracts</p>
          <p>• Secure billing through Shopify</p>
          <p>• 24/7 support available</p>
        </div>
      </div>
      
      <script>
        async function subscribeToPlan(planId) {
          try {
            const response = await fetch('/billing/subscribe/' + planId, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json'
              }
            });
            
            const data = await response.json();
            
            if (data.success && data.confirmationUrl) {
              // Redirect to Shopify billing confirmation
              top.location.href = data.confirmationUrl;
            } else {
              alert('Error: ' + (data.error || 'Failed to create subscription'));
            }
          } catch (error) {
            console.error('Subscription error:', error);
            alert('Failed to create subscription. Please try again.');
          }
        }
        
        // Check for billing status in URL
        const urlParams = new URLSearchParams(window.location.search);
        const billingStatus = urlParams.get('billing');
        
        if (billingStatus === 'success') {
          alert('✅ Subscription activated successfully!');
          // Redirect to main app
          setTimeout(() => {
            top.location.href = '/?shop=${shop?.domain || ''}';
          }, 2000);
        } else if (billingStatus === 'error') {
          alert('❌ There was an error with your subscription. Please try again.');
        }
      </script>
    </body>
    </html>
  `;
}

export default router;