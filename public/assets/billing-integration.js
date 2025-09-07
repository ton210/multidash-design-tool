// ========================================
// CLIENT-SIDE BILLING INTEGRATION
// ========================================

class BillingManager {
  constructor() {
    this.currentPlan = null;
    this.usage = null;
    this.limits = null;
    this.billingStatus = 'unknown';
    
    this.init();
  }
  
  async init() {
    await this.loadBillingStatus();
    this.setupEventListeners();
    this.showUsageIndicators();
  }
  
  async loadBillingStatus() {
    try {
      const response = await fetch('/billing/status');
      const data = await response.json();
      
      if (data.success) {
        this.currentPlan = data.subscription;
        this.usage = data.usage;
        this.limits = data.subscription?.limits;
        this.billingStatus = data.subscription?.status || 'inactive';
      }
    } catch (error) {
      console.error('Failed to load billing status:', error);
    }
  }
  
  setupEventListeners() {
    // Listen for design events to check limits
    document.addEventListener('design:beforeCreate', (e) => {
      this.checkDesignLimit(e);
    });
    
    document.addEventListener('template:beforeLoad', (e) => {
      this.checkTemplateAccess(e);
    });
    
    document.addEventListener('api:beforeCall', (e) => {
      this.checkApiAccess(e);
    });
  }
  
  async checkDesignLimit(event) {
    if (!this.limits || this.limits.designs_per_month === -1) return; // Unlimited
    
    const currentUsage = this.usage?.designsCreated || 0;
    const limit = this.limits.designs_per_month;
    
    if (currentUsage >= limit) {
      event.preventDefault();
      this.showUpgradeModal('design_limit', {
        message: `You've reached your monthly design limit (${currentUsage}/${limit})`,
        feature: 'design creation',
        upgradeRequired: 'Professional'
      });
    }
  }
  
  async checkTemplateAccess(event) {
    if (!this.limits || this.limits.templates === 'premium' || this.limits.templates === 'custom') return;
    
    const templateType = event.detail?.templateType;
    if (templateType === 'premium') {
      event.preventDefault();
      this.showUpgradeModal('template_access', {
        message: 'Premium templates are not included in your current plan',
        feature: 'premium templates',
        upgradeRequired: 'Professional'
      });
    }
  }
  
  async checkApiAccess(event) {
    if (!this.limits || this.limits.api_access) return;
    
    event.preventDefault();
    this.showUpgradeModal('api_access', {
      message: 'API access is not included in your current plan',
      feature: 'API access',
      upgradeRequired: 'Professional'
    });
  }
  
  showUsageIndicators() {
    if (!this.currentPlan || !this.usage) return;
    
    // Add usage indicator to the design interface
    const usageIndicator = document.createElement('div');
    usageIndicator.className = 'usage-indicator';
    usageIndicator.innerHTML = `
      <div class="usage-card">
        <div class="usage-header">
          <span class="plan-badge">${this.currentPlan.planType.toUpperCase()} PLAN</span>
          <button class="usage-details-btn" onclick="billingManager.showUsageDetails()">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor">
              <circle cx="12" cy="12" r="10"></circle>
              <line x1="12" y1="16" x2="12" y2="12"></line>
              <line x1="12" y1="8" x2="12" y2="8"></line>
            </svg>
          </button>
        </div>
        ${this.generateUsageHTML()}
      </div>
    `;
    
    // Insert into designer interface
    const designerHeader = document.querySelector('.designer-header');
    if (designerHeader) {
      designerHeader.appendChild(usageIndicator);
    }
  }
  
  generateUsageHTML() {
    const designUsage = this.usage?.designsCreated || 0;
    const designLimit = this.limits?.designs_per_month || -1;
    
    if (designLimit === -1) {
      return '<div class="usage-unlimited">✨ Unlimited Designs</div>';
    }
    
    const percentage = Math.min(100, (designUsage / designLimit) * 100);
    const isNearLimit = percentage > 80;
    
    return `
      <div class="usage-item ${isNearLimit ? 'near-limit' : ''}">
        <span class="usage-label">Designs this month</span>
        <div class="usage-bar">
          <div class="usage-fill" style="width: ${percentage}%"></div>
        </div>
        <span class="usage-text">${designUsage} / ${designLimit}</span>
      </div>
    `;
  }
  
  showUpgradeModal(reason, details) {
    const modal = document.createElement('div');
    modal.className = 'billing-upgrade-modal';
    modal.innerHTML = `
      <div class="upgrade-modal-content">
        <div class="upgrade-header">
          <h3>🚀 Upgrade Required</h3>
          <button class="close-upgrade-modal">×</button>
        </div>
        
        <div class="upgrade-body">
          <div class="limit-message">
            <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="#f59e0b">
              <circle cx="12" cy="12" r="10"></circle>
              <line x1="15" y1="9" x2="9" y2="15"></line>
              <line x1="9" y1="9" x2="15" y2="15"></line>
            </svg>
            <p>${details.message}</p>
          </div>
          
          <div class="upgrade-benefits">
            <h4>Upgrade to ${details.upgradeRequired} Plan and get:</h4>
            <ul>
              <li>✅ Unlimited ${details.feature}</li>
              <li>✅ Advanced design tools</li>
              <li>✅ Premium templates</li>
              <li>✅ Priority support</li>
              <li>✅ Analytics dashboard</li>
            </ul>
          </div>
        </div>
        
        <div class="upgrade-actions">
          <button class="btn btn-secondary close-upgrade">Maybe Later</button>
          <button class="btn btn-primary upgrade-now" onclick="billingManager.redirectToBilling()">
            Upgrade Now - Only $29.99/month
          </button>
        </div>
      </div>
    `;
    
    document.body.appendChild(modal);
    
    // Event listeners
    modal.querySelector('.close-upgrade-modal').addEventListener('click', () => {
      document.body.removeChild(modal);
    });
    
    modal.querySelector('.close-upgrade').addEventListener('click', () => {
      document.body.removeChild(modal);
    });
    
    // Auto-remove after 10 seconds
    setTimeout(() => {
      if (document.body.contains(modal)) {
        document.body.removeChild(modal);
      }
    }, 10000);
  }
  
  redirectToBilling() {
    // Redirect to billing page
    const shop = new URLSearchParams(window.location.search).get('shop');
    window.top.location.href = `/billing?shop=${shop}&upgrade=true`;
  }
  
  showUsageDetails() {
    const modal = document.createElement('div');
    modal.className = 'usage-details-modal';
    modal.innerHTML = `
      <div class="usage-modal-content">
        <div class="usage-modal-header">
          <h3>📊 Usage Details</h3>
          <button class="close-usage-modal">×</button>
        </div>
        
        <div class="usage-stats">
          <div class="stat-card">
            <h4>Current Plan</h4>
            <p class="stat-value">${this.currentPlan?.planType?.toUpperCase() || 'No Plan'}</p>
          </div>
          
          <div class="stat-card">
            <h4>Designs Created</h4>
            <p class="stat-value">${this.usage?.designsCreated || 0}</p>
            ${this.limits?.designs_per_month > 0 ? 
              `<p class="stat-limit">of ${this.limits.designs_per_month} allowed</p>` : 
              '<p class="stat-unlimited">Unlimited</p>'
            }
          </div>
          
          <div class="stat-card">
            <h4>Storage Used</h4>
            <p class="stat-value">${this.usage?.storageUsed || '0 MB'}</p>
            ${this.limits?.storage_gb > 0 ?
              `<p class="stat-limit">of ${this.limits.storage_gb} GB allowed</p>` :
              '<p class="stat-unlimited">Unlimited</p>'
            }
          </div>
          
          <div class="stat-card">
            <h4>Billing Period</h4>
            <p class="stat-value">Monthly</p>
            <p class="stat-limit">Resets on ${this.getNextBillingDate()}</p>
          </div>
        </div>
        
        <div class="plan-actions">
          <button class="btn btn-primary" onclick="billingManager.redirectToBilling()">
            Manage Subscription
          </button>
        </div>
      </div>
    `;
    
    document.body.appendChild(modal);
    
    modal.querySelector('.close-usage-modal').addEventListener('click', () => {
      document.body.removeChild(modal);
    });
  }
  
  getNextBillingDate() {
    const now = new Date();
    const nextMonth = new Date(now.getFullYear(), now.getMonth() + 1, 1);
    return nextMonth.toLocaleDateString();
  }
  
  // Public API for checking limits
  async checkLimit(feature) {
    try {
      const response = await fetch(`/billing/check-limits/${feature}`);
      const data = await response.json();
      
      return {
        allowed: data.allowed,
        reason: data.reason,
        current: data.current,
        limit: data.limit
      };
    } catch (error) {
      console.error('Error checking limit:', error);
      return { allowed: true }; // Fail open
    }
  }
  
  // Track usage client-side
  async trackUsage(feature, quantity = 1, metadata = {}) {
    try {
      await fetch('/billing/track-usage', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          event: feature,
          metadata: {
            ...metadata,
            timestamp: new Date().toISOString(),
            userAgent: navigator.userAgent,
            url: window.location.href
          }
        })
      });
    } catch (error) {
      console.warn('Failed to track usage:', error);
    }
  }
}

// ========================================
// ENHANCED DESIGN TOOL INTEGRATION
// ========================================

// Integrate billing with the design tool
if (typeof window.MultidashDesigner !== 'undefined') {
  const originalDesigner = window.MultidashDesigner;
  
  class BillingAwareDesigner extends originalDesigner {
    constructor(config) {
      super(config);
      this.billingManager = new BillingManager();
    }
    
    async saveDesign() {
      // Check billing before saving
      const limitCheck = await this.billingManager.checkLimit('design_creation');
      
      if (!limitCheck.allowed) {
        this.billingManager.showUpgradeModal('design_limit', {
          message: limitCheck.reason,
          feature: 'design creation',
          upgradeRequired: 'Professional'
        });
        return;
      }
      
      // Track usage
      await this.billingManager.trackUsage('design_creation', 1, {
        designComplexity: this.calculateComplexity(),
        elementCount: this.canvas?.getObjects()?.length || 0
      });
      
      // Call original save method
      return super.saveDesign();
    }
    
    async handleImageUpload(event) {
      // Track image upload
      await this.billingManager.trackUsage('image_upload', event.target.files.length);
      
      // Call original method
      return super.handleImageUpload(event);
    }
    
    async loadTemplate(templateId) {
      // Check template access
      const limitCheck = await this.billingManager.checkLimit('premium_templates');
      
      if (!limitCheck.allowed) {
        this.billingManager.showUpgradeModal('template_access', {
          message: limitCheck.reason,
          feature: 'premium templates',
          upgradeRequired: 'Professional'
        });
        return;
      }
      
      // Track template usage
      await this.billingManager.trackUsage('template_used', 1, { templateId });
      
      // Call original method
      return super.loadTemplate(templateId);
    }
    
    calculateComplexity() {
      if (!this.canvas) return 'simple';
      
      const objects = this.canvas.getObjects();
      const userObjects = objects.filter(obj => 
        obj !== this.backgroundImage && 
        obj !== this.maskImage && 
        obj !== this.clipGuide
      );
      
      let score = 0;
      
      userObjects.forEach(obj => {
        if (obj.type === 'text') score += 1;
        if (obj.type === 'image') score += 2;
        if (obj.filters && obj.filters.length > 0) score += 1;
        if (obj.shadow) score += 1;
      });
      
      if (score >= 10) return 'complex';
      if (score >= 5) return 'medium';
      return 'simple';
    }
  }
  
  // Replace the global designer
  window.MultidashDesigner = BillingAwareDesigner;
}

// Initialize billing manager
window.billingManager = new BillingManager();

// ========================================
// BILLING UI COMPONENTS
// ========================================

// Add billing styles
const billingStyles = document.createElement('style');
billingStyles.textContent = `
  /* Usage Indicator */
  .usage-indicator {
    position: absolute;
    top: 20px;
    right: 80px;
    z-index: 1000;
  }
  
  .usage-card {
    background: linear-gradient(135deg, #f0f9ff, #e0f2fe);
    border: 1px solid #bfdbfe;
    border-radius: 12px;
    padding: 12px 16px;
    box-shadow: 0 4px 12px rgba(59, 130, 246, 0.15);
    min-width: 200px;
  }
  
  .usage-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 8px;
  }
  
  .plan-badge {
    background: linear-gradient(135deg, #1e3a8a, #3730a3);
    color: white;
    padding: 4px 12px;
    border-radius: 6px;
    font-size: 11px;
    font-weight: 700;
    letter-spacing: 0.5px;
  }
  
  .usage-details-btn {
    background: none;
    border: none;
    color: #6b7280;
    cursor: pointer;
    padding: 4px;
    border-radius: 4px;
    transition: all 0.3s;
  }
  
  .usage-details-btn:hover {
    background: #e5e7eb;
    color: #374151;
  }
  
  .usage-item {
    margin-bottom: 8px;
  }
  
  .usage-item.near-limit .usage-fill {
    background: linear-gradient(90deg, #f59e0b, #d97706);
  }
  
  .usage-label {
    display: block;
    font-size: 12px;
    color: #6b7280;
    margin-bottom: 4px;
  }
  
  .usage-bar {
    width: 100%;
    height: 8px;
    background: #e5e7eb;
    border-radius: 4px;
    overflow: hidden;
    margin-bottom: 4px;
  }
  
  .usage-fill {
    height: 100%;
    background: linear-gradient(90deg, #10b981, #059669);
    transition: width 0.3s ease;
  }
  
  .usage-text {
    font-size: 12px;
    color: #374151;
    font-weight: 600;
  }
  
  .usage-unlimited {
    color: #10b981;
    font-weight: 600;
    font-size: 13px;
    text-align: center;
    padding: 4px 0;
  }
  
  /* Upgrade Modal */
  .billing-upgrade-modal {
    position: fixed;
    top: 0;
    left: 0;
    width: 100%;
    height: 100%;
    background: rgba(15, 23, 42, 0.8);
    backdrop-filter: blur(8px);
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 10000;
    animation: fadeIn 0.3s ease;
  }
  
  .upgrade-modal-content {
    background: white;
    border-radius: 16px;
    width: 500px;
    max-width: 90%;
    max-height: 80vh;
    overflow-y: auto;
    box-shadow: 0 25px 50px rgba(0, 0, 0, 0.25);
    animation: slideUp 0.3s ease;
  }
  
  .upgrade-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 24px 28px;
    border-bottom: 1px solid #e5e7eb;
    background: linear-gradient(135deg, #fef3c7, #fed7aa);
  }
  
  .upgrade-header h3 {
    margin: 0;
    color: #92400e;
    font-size: 20px;
    font-weight: 700;
  }
  
  .close-upgrade-modal {
    background: none;
    border: none;
    font-size: 24px;
    cursor: pointer;
    color: #6b7280;
    width: 32px;
    height: 32px;
    border-radius: 50%;
    display: flex;
    align-items: center;
    justify-content: center;
    transition: all 0.3s;
  }
  
  .close-upgrade-modal:hover {
    background: #f3f4f6;
    color: #374151;
  }
  
  .upgrade-body {
    padding: 28px;
  }
  
  .limit-message {
    text-align: center;
    margin-bottom: 24px;
  }
  
  .limit-message svg {
    margin-bottom: 12px;
  }
  
  .limit-message p {
    font-size: 16px;
    color: #374151;
    line-height: 1.6;
  }
  
  .upgrade-benefits h4 {
    color: #1f2937;
    margin-bottom: 16px;
    font-size: 18px;
  }
  
  .upgrade-benefits ul {
    list-style: none;
    padding: 0;
    margin: 0;
  }
  
  .upgrade-benefits li {
    padding: 8px 0;
    color: #374151;
    font-weight: 500;
  }
  
  .upgrade-actions {
    display: flex;
    gap: 12px;
    justify-content: flex-end;
    padding: 0 28px 28px 28px;
    border-top: 1px solid #e5e7eb;
    margin-top: 24px;
    padding-top: 24px;
  }
  
  /* Usage Details Modal */
  .usage-details-modal {
    position: fixed;
    top: 0;
    left: 0;
    width: 100%;
    height: 100%;
    background: rgba(15, 23, 42, 0.8);
    backdrop-filter: blur(8px);
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 10000;
    animation: fadeIn 0.3s ease;
  }
  
  .usage-modal-content {
    background: white;
    border-radius: 16px;
    width: 600px;
    max-width: 90%;
    box-shadow: 0 25px 50px rgba(0, 0, 0, 0.25);
    animation: slideUp 0.3s ease;
  }
  
  .usage-modal-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 24px 28px;
    border-bottom: 1px solid #e5e7eb;
    background: linear-gradient(135deg, #f0f9ff, #e0f2fe);
  }
  
  .usage-stats {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
    gap: 16px;
    padding: 28px;
  }
  
  .stat-card {
    background: linear-gradient(135deg, #f8fafc, #f1f5f9);
    padding: 20px;
    border-radius: 12px;
    text-align: center;
    border: 1px solid #e2e8f0;
  }
  
  .stat-card h4 {
    margin: 0 0 12px 0;
    color: #64748b;
    font-size: 14px;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.5px;
  }
  
  .stat-value {
    font-size: 24px;
    font-weight: 800;
    color: #1e3a8a;
    margin-bottom: 4px;
  }
  
  .stat-limit {
    font-size: 12px;
    color: #6b7280;
    margin: 0;
  }
  
  .stat-unlimited {
    font-size: 12px;
    color: #10b981;
    font-weight: 600;
    margin: 0;
  }
  
  .plan-actions {
    padding: 0 28px 28px 28px;
    text-align: center;
  }
  
  /* Mobile responsive */
  @media (max-width: 768px) {
    .usage-indicator {
      position: static;
      margin: 8px 0;
    }
    
    .usage-card {
      min-width: auto;
    }
    
    .usage-stats {
      grid-template-columns: 1fr 1fr;
      gap: 12px;
      padding: 20px;
    }
    
    .stat-card {
      padding: 16px;
    }
    
    .stat-value {
      font-size: 20px;
    }
  }
  
  @keyframes fadeIn {
    from { opacity: 0; }
    to { opacity: 1; }
  }
  
  @keyframes slideUp {
    from { 
      transform: translateY(30px);
      opacity: 0;
    }
    to { 
      transform: translateY(0);
      opacity: 1;
    }
  }
`;

document.head.appendChild(billingStyles);