// ========================================
// QSTOMIZE COMPREHENSIVE DESIGN TOOL - ZAKEKE-LIKE FEATURES
// ========================================

// Prevent duplicate loading
if (typeof window.QstomizeDesigner === 'undefined') {

class QstomizeDesigner {
  constructor(config) {
    this.config = config || {};
    this.canvas = null;
    this.fabricCanvas = null;
    this.backgroundImage = null;
    this.maskImage = null;
    this.elements = [];
    this.savedDesigns = this.loadSavedDesigns();
    this.currentVariantId = null;
    this.history = [];
    this.historyStep = -1;
    this.isRedoing = false;
    this.cropRect = null;
    this.isCropping = false;
    this.croppingObject = null;
    this.isReordering = false;
    this.sessionDesign = null;
    this.isLoadingDesign = false;
    this.preservedCanvasData = null;
    this.simpleMode = false;
    
    // Advanced features
    this.selectedObjects = [];
    this.clipartLibrary = [];
    this.templates = [];
    this.productColors = [];
    this.currentProductColor = null;
    this.quantityInfo = null;
    this.volumeDiscountCalculator = null;
    this.layers = [];
    this.guides = [];
    this.snapToGuides = true;
    this.gridVisible = false;
    this.rulers = false;
    
    // Advanced text features
    this.fonts = [
      'Arial', 'Helvetica', 'Times New Roman', 'Georgia', 'Verdana',
      'Trebuchet MS', 'Impact', 'Comic Sans MS', 'Courier New',
      'Lucida Console', 'Palatino', 'Garamond', 'Bookman', 'Avant Garde'
    ];
    this.textEffects = ['none', 'shadow', 'outline', 'glow', 'letterpress', 'emboss'];
    
    // Drawing tools
    this.drawingMode = false;
    this.brushSize = 5;
    this.brushColor = '#000000';
    this.drawingTools = ['pen', 'marker', 'spray', 'circle', 'square', 'pattern'];
    
    // Filter and effects
    this.filters = {
      brightness: 0,
      contrast: 0,
      saturation: 0,
      hue: 0,
      blur: 0,
      noise: 0,
      vintage: false,
      sepia: false,
      blackWhite: false
    };
    
    // Cloudinary configuration
    this.cloudinaryConfig = {
      serverUrl: process.env.CLOUDINARY_SERVER_URL || 'https://api.cloudinary.com/v1_1',
      cloudName: process.env.CLOUDINARY_CLOUD_NAME || 'your-cloud-name',
      uploadPreset: process.env.CLOUDINARY_UPLOAD_PRESET || 'qstomize_designs',
      apiKey: process.env.CLOUDINARY_API_KEY
    };
    
    // Bulk pricing integration
    this.bulkPricing = {
      enabled: false,
      tiers: [],
      calculator: null
    };
    
    this.init();
  }

  init() {
    // Load required libraries
    Promise.all([
      this.loadFabricJS(),
      this.loadCropperJS(),
      this.loadCloudinaryWidget(),
      this.loadAdditionalLibraries()
    ]).then(() => {
      this.setupCanvas();
      setTimeout(() => {
        this.setupEventListeners();
        this.setupKeyboardShortcuts();
        this.setupAnimations();
        this.checkForEditMode();
        this.initializeNewFeatures();
        this.initializeBulkPricing();
        this.initializeMobileEnhancements();
        this.setupModeToggle();
      }, 100);
    }).catch(error => {
      console.error('Failed to load required libraries:', error);
      this.showNotification('Failed to load designer. Please refresh the page.', 'error');
    });
  }

  // Load additional libraries
  loadAdditionalLibraries() {
    return Promise.all([
      this.loadLibrary('https://cdnjs.cloudflare.com/ajax/libs/color-js/1.0.5/color.min.js'),
      this.loadLibrary('https://cdnjs.cloudflare.com/ajax/libs/lodash.js/4.17.21/lodash.min.js'),
      this.loadLibrary('https://cdnjs.cloudflare.com/ajax/libs/hammer.js/2.0.8/hammer.min.js')
    ]);
  }

  loadLibrary(url) {
    return new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = url;
      script.onload = resolve;
      script.onerror = reject;
      document.head.appendChild(script);
    });
  }

  // Mode toggle between simple and advanced
  setupModeToggle() {
    const modeToggle = document.createElement('div');
    modeToggle.className = 'mode-toggle';
    modeToggle.innerHTML = `
      <button class="mode-btn ${!this.simpleMode ? 'active' : ''}" data-mode="advanced">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor">
          <circle cx="12" cy="12" r="3"/>
          <path d="m12 1 0 6m0 6 0 6m11-7-6 0m-6 0-6 0m15.364-6.364-4.243 4.243m-6.435 0-4.243-4.243m12.728 6.364-4.243-4.243m-6.435 0-4.243 4.243"/>
        </svg>
        Advanced
      </button>
      <button class="mode-btn ${this.simpleMode ? 'active' : ''}" data-mode="simple">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor">
          <circle cx="12" cy="12" r="10"/>
          <line x1="12" y1="16" x2="12" y2="12"/>
          <line x1="12" y1="8" x2="12" y2="8"/>
        </svg>
        Simple
      </button>
    `;

    const header = document.querySelector('.designer-header .header-left');
    if (header) {
      header.appendChild(modeToggle);
    }

    // Mode toggle event listeners
    modeToggle.querySelectorAll('.mode-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const mode = e.currentTarget.dataset.mode;
        this.switchMode(mode);
        modeToggle.querySelectorAll('.mode-btn').forEach(b => b.classList.remove('active'));
        e.currentTarget.classList.add('active');
      });
    });
  }

  switchMode(mode) {
    this.simpleMode = mode === 'simple';
    
    // Hide/show advanced features
    const advancedFeatures = document.querySelectorAll('.advanced-only');
    const simpleFeatures = document.querySelectorAll('.simple-only');
    
    advancedFeatures.forEach(el => {
      el.style.display = this.simpleMode ? 'none' : 'block';
    });
    
    simpleFeatures.forEach(el => {
      el.style.display = this.simpleMode ? 'block' : 'none';
    });
    
    // Update toolbar
    this.updateToolbarForMode();
    this.showNotification(`Switched to ${mode} mode`, 'info');
  }

  updateToolbarForMode() {
    const toolbar = document.querySelector('.designer-toolbar');
    if (!toolbar) return;

    if (this.simpleMode) {
      // Simple mode - only basic tools
      toolbar.innerHTML = `
        <div class="tool-section">
          <h3>Basic Tools</h3>
          <button class="tool-btn upload-image-btn">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor">
              <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4M17 8l-5-5-5 5M12 3v12"/>
            </svg>
            Upload Image
            <input type="file" class="image-upload-input" accept="image/*" multiple style="display: none;">
          </button>
          
          <button class="tool-btn add-text-btn">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor">
              <path d="M13 7L8 7M8 7L8 17M8 17L13 17M6 3L18 3M12 3L12 21"/>
            </svg>
            Add Text
          </button>
          
          <button class="tool-btn save-design-btn">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor">
              <path d="M19 21H5a2 2 0 01-2-2V5a2 2 0 012-2h11l5 5v11a2 2 0 01-2 2z"/>
            </svg>
            Save
          </button>
          
          <button class="tool-btn load-design-btn">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor">
              <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/>
            </svg>
            Load
          </button>
        </div>
      `;
    } else {
      // Advanced mode - full toolbar
      this.setupAdvancedToolbar();
    }
    
    this.setupToolbarEventListeners();
  }

  setupAdvancedToolbar() {
    const toolbar = document.querySelector('.designer-toolbar');
    if (!toolbar) return;

    toolbar.innerHTML = `
      <div class="tool-section">
        <h3>Upload & Media</h3>
        <button class="tool-btn upload-image-btn">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor">
            <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4M17 8l-5-5-5 5M12 3v12"/>
          </svg>
          Upload Image
          <input type="file" class="image-upload-input" accept="image/*" multiple style="display: none;">
        </button>
        
        <button class="tool-btn clipart-btn advanced-only">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor">
            <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/>
          </svg>
          Clipart Library
        </button>
        
        <button class="tool-btn templates-btn advanced-only">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor">
            <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/>
          </svg>
          Templates
        </button>
      </div>
      
      <div class="tool-section">
        <h3>Text & Drawing</h3>
        <button class="tool-btn add-text-btn">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor">
            <path d="M13 7L8 7M8 7L8 17M8 17L13 17M6 3L18 3M12 3L12 21"/>
          </svg>
          Add Text
        </button>
        
        <button class="tool-btn drawing-tools-btn advanced-only">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor">
            <path d="M12 19l7-7 3 3-7 7-3-3z M18 13l-1.5-7.5L2 2l3.5 14.5L13 18l5-5z"/>
          </svg>
          Drawing Tools
        </button>
        
        <button class="tool-btn shapes-btn advanced-only">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor">
            <rect x="3" y="3" width="18" height="18" rx="2" ry="2"/>
          </svg>
          Shapes
        </button>
      </div>
      
      <div class="tool-section advanced-only">
        <h3>Layout & Guides</h3>
        <button class="tool-btn grid-toggle-btn">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor">
            <rect x="3" y="3" width="18" height="18" rx="2" ry="2"/>
            <line x1="9" y1="3" x2="9" y2="21"/>
            <line x1="15" y1="3" x2="15" y2="21"/>
            <line x1="3" y1="9" x2="21" y2="9"/>
            <line x1="3" y1="15" x2="21" y2="15"/>
          </svg>
          Toggle Grid
        </button>
        
        <button class="tool-btn rulers-btn">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor">
            <path d="M3 3v18h18V3H3zm2 2h14v14H5V5z"/>
          </svg>
          Rulers
        </button>
        
        <button class="tool-btn guides-btn">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor">
            <line x1="4" y1="21" x2="4" y2="14"/>
            <line x1="4" y1="10" x2="4" y2="3"/>
            <line x1="12" y1="21" x2="12" y2="12"/>
            <line x1="12" y1="8" x2="12" y2="3"/>
            <line x1="20" y1="21" x2="20" y2="16"/>
            <line x1="20" y1="12" x2="20" y2="3"/>
          </svg>
          Guides
        </button>
      </div>
      
      <div class="tool-section">
        <h3>Save & Load</h3>
        <button class="tool-btn save-design-btn">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor">
            <path d="M19 21H5a2 2 0 01-2-2V5a2 2 0 012-2h11l5 5v11a2 2 0 01-2 2z"/>
          </svg>
          Save Design
        </button>
        
        <button class="tool-btn load-design-btn">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor">
            <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/>
          </svg>
          Load Design
        </button>
        
        <button class="tool-btn export-btn advanced-only">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor">
            <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4M7 10l5-5 5 5M12 15V4"/>
          </svg>
          Export
        </button>
      </div>
    `;
  }

  // Initialize bulk pricing functionality
  initializeBulkPricing() {
    // Load bulk pricing calculator if available
    if (typeof VolumeDiscountCalculator !== 'undefined') {
      this.bulkPricing.calculator = new VolumeDiscountCalculator();
      this.bulkPricing.enabled = true;
      this.setupBulkPricingIntegration();
    }
  }

  setupBulkPricingIntegration() {
    // Add pricing display to designer
    const pricingDisplay = document.createElement('div');
    pricingDisplay.className = 'bulk-pricing-display';
    pricingDisplay.innerHTML = `
      <div class="pricing-info">
        <h4>Volume Pricing</h4>
        <div class="price-tiers"></div>
        <div class="current-price">
          <span class="quantity">Qty: 1</span>
          <span class="unit-price">$0.00 each</span>
          <span class="total-price">Total: $0.00</span>
        </div>
      </div>
    `;

    const footer = document.querySelector('.designer-footer');
    if (footer) {
      footer.insertBefore(pricingDisplay, footer.firstChild);
    }

    this.updatePricingDisplay();
  }

  updatePricingDisplay() {
    if (!this.bulkPricing.enabled) return;

    const display = document.querySelector('.bulk-pricing-display');
    if (!display) return;

    // Get current variant and quantity
    const variantId = this.currentVariantId;
    const quantity = this.getQuantity();

    // Update pricing based on volume tiers
    this.bulkPricing.calculator?.updateForQuantity(quantity, variantId);
  }

  getQuantity() {
    const qtyInput = document.querySelector('[data-qty-input]') || 
                    document.querySelector('input[name="quantity"]') ||
                    { value: 1 };
    return parseInt(qtyInput.value) || 1;
  }

  // Enhanced canvas setup with advanced features
  setupCanvas() {
    const checkCanvas = () => {
      const canvasElement = document.getElementById('designer-canvas');
      if (canvasElement) {
        const container = document.querySelector('.canvas-container');
        const isMobile = window.innerWidth <= 768;
        let canvasSize = 800;
        
        if (container) {
          const containerWidth = container.offsetWidth - 40;
          const containerHeight = container.offsetHeight - 40;
          canvasSize = Math.min(containerWidth, containerHeight, 800);
          if (isMobile) {
            canvasSize = Math.max(canvasSize, 280);
          } else {
            canvasSize = Math.max(canvasSize, 500);
          }
        }
        
        this.canvas = new fabric.Canvas('designer-canvas', {
          backgroundColor: '#ffffff',
          preserveObjectStacking: true,
          width: canvasSize,
          height: canvasSize,
          isDrawingMode: false,
          selection: true,
          snapAngle: 15,
          snapThreshold: 5
        });

        // Advanced canvas features
        this.setupAdvancedCanvasFeatures();
        this.setupCanvasEvents();
        this.setupDrawingBrush();
        
        this.handleResize();
        window.addEventListener('resize', () => this.handleResize());
        
        if (isMobile) {
          setTimeout(() => {
            this.setupCanvasMobile();
          }, 50);
        }
      } else {
        setTimeout(checkCanvas, 100);
      }
    };
    checkCanvas();
  }

  setupAdvancedCanvasFeatures() {
    // Grid setup
    this.setupGrid();
    
    // Rulers setup
    this.setupRulers();
    
    // Snapping
    this.setupSnapping();
    
    // Advanced selection controls
    this.setupAdvancedControls();
  }

  setupGrid() {
    const gridSize = 20;
    const canvasWidth = this.canvas.width;
    const canvasHeight = this.canvas.height;
    
    const grid = [];
    
    // Vertical lines
    for (let i = 0; i <= canvasWidth; i += gridSize) {
      grid.push(new fabric.Line([i, 0, i, canvasHeight], {
        stroke: '#e0e0e0',
        strokeWidth: 1,
        selectable: false,
        evented: false,
        excludeFromExport: true,
        opacity: 0.5
      }));
    }
    
    // Horizontal lines
    for (let i = 0; i <= canvasHeight; i += gridSize) {
      grid.push(new fabric.Line([0, i, canvasWidth, i], {
        stroke: '#e0e0e0',
        strokeWidth: 1,
        selectable: false,
        evented: false,
        excludeFromExport: true,
        opacity: 0.5
      }));
    }
    
    this.grid = new fabric.Group(grid, {
      selectable: false,
      evented: false,
      excludeFromExport: true,
      visible: false
    });
    
    this.canvas.add(this.grid);
    this.canvas.sendToBack(this.grid);
  }

  setupRulers() {
    // Ruler implementation - simplified for now
    this.rulers = {
      horizontal: null,
      vertical: null,
      visible: false
    };
  }

  setupSnapping() {
    this.canvas.on('object:moving', (e) => {
      if (!this.snapToGuides) return;
      
      const obj = e.target;
      const snapThreshold = 10;
      
      // Snap to grid
      if (this.gridVisible) {
        const gridSize = 20;
        obj.left = Math.round(obj.left / gridSize) * gridSize;
        obj.top = Math.round(obj.top / gridSize) * gridSize;
      }
      
      // Snap to other objects
      this.canvas.forEachObject((target) => {
        if (target === obj) return;
        
        const objBounds = obj.getBoundingRect();
        const targetBounds = target.getBoundingRect();
        
        // Horizontal snapping
        if (Math.abs(objBounds.top - targetBounds.top) < snapThreshold) {
          obj.top = target.top;
        }
        if (Math.abs(objBounds.top - (targetBounds.top + targetBounds.height)) < snapThreshold) {
          obj.top = target.top + target.height;
        }
        
        // Vertical snapping
        if (Math.abs(objBounds.left - targetBounds.left) < snapThreshold) {
          obj.left = target.left;
        }
        if (Math.abs(objBounds.left - (targetBounds.left + targetBounds.width)) < snapThreshold) {
          obj.left = target.left + target.width;
        }
      });
      
      obj.setCoords();
      this.canvas.renderAll();
    });
  }

  setupAdvancedControls() {
    // Custom corner controls
    fabric.Object.prototype.set({
      transparentCorners: false,
      cornerColor: '#2563eb',
      cornerStrokeColor: '#ffffff',
      borderColor: '#2563eb',
      cornerSize: 8,
      cornerStyle: 'circle',
      borderScaleFactor: 2,
      padding: 5
    });
    
    // Enhanced control icons
    const controls = fabric.Object.prototype.controls;
    
    // Delete control
    controls.deleteControl = new fabric.Control({
      x: 0.5,
      y: -0.5,
      offsetY: -16,
      offsetX: 16,
      cursorStyle: 'pointer',
      mouseUpHandler: this.deleteObject.bind(this),
      render: this.renderDeleteIcon.bind(this),
      cornerSize: 24
    });
    
    // Clone control
    controls.clone = new fabric.Control({
      x: -0.5,
      y: -0.5,
      offsetY: -16,
      offsetX: -16,
      cursorStyle: 'pointer',
      mouseUpHandler: this.cloneObject.bind(this),
      render: this.renderCloneIcon.bind(this),
      cornerSize: 24
    });
  }

  renderDeleteIcon(ctx, left, top, styleOverride, fabricObject) {
    const size = 24;
    ctx.save();
    ctx.translate(left, top);
    ctx.rotate(fabric.util.degreesToRadians(fabricObject.angle));
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(0, 0, size/2, 0, 2 * Math.PI);
    ctx.fill();
    
    // X mark
    ctx.strokeStyle = 'white';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-6, -6);
    ctx.lineTo(6, 6);
    ctx.moveTo(6, -6);
    ctx.lineTo(-6, 6);
    ctx.stroke();
    ctx.restore();
  }

  renderCloneIcon(ctx, left, top, styleOverride, fabricObject) {
    const size = 24;
    ctx.save();
    ctx.translate(left, top);
    ctx.rotate(fabric.util.degreesToRadians(fabricObject.angle));
    ctx.fillStyle = '#10b981';
    ctx.beginPath();
    ctx.arc(0, 0, size/2, 0, 2 * Math.PI);
    ctx.fill();
    
    // Plus sign
    ctx.strokeStyle = 'white';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-6, 0);
    ctx.lineTo(6, 0);
    ctx.moveTo(0, -6);
    ctx.lineTo(0, 6);
    ctx.stroke();
    ctx.restore();
  }

  deleteObject(eventData, transform) {
    const target = transform.target;
    const canvas = target.canvas;
    canvas.remove(target);
    canvas.requestRenderAll();
    this.saveHistory();
    return true;
  }

  cloneObject(eventData, transform) {
    const target = transform.target;
    const canvas = target.canvas;
    
    target.clone((cloned) => {
      cloned.set({
        left: cloned.left + 20,
        top: cloned.top + 20
      });
      canvas.add(cloned);
      canvas.setActiveObject(cloned);
      canvas.requestRenderAll();
      this.saveHistory();
    });
    return true;
  }

  setupDrawingBrush() {
    // Setup different brush types
    this.canvas.freeDrawingBrush = new fabric.PencilBrush(this.canvas);
    this.canvas.freeDrawingBrush.width = this.brushSize;
    this.canvas.freeDrawingBrush.color = this.brushColor;
    
    // Add spray brush
    this.sprayBrush = new fabric.SprayBrush(this.canvas);
    this.patternBrush = new fabric.PatternBrush(this.canvas);
  }

  // Drawing tools methods
  activateDrawingTool(tool) {
    this.canvas.isDrawingMode = true;
    
    switch(tool) {
      case 'pen':
        this.canvas.freeDrawingBrush = new fabric.PencilBrush(this.canvas);
        break;
      case 'marker':
        this.canvas.freeDrawingBrush = new fabric.PencilBrush(this.canvas);
        this.canvas.freeDrawingBrush.width = this.brushSize * 2;
        break;
      case 'spray':
        this.canvas.freeDrawingBrush = this.sprayBrush;
        break;
      case 'pattern':
        this.canvas.freeDrawingBrush = this.patternBrush;
        break;
    }
    
    this.canvas.freeDrawingBrush.width = this.brushSize;
    this.canvas.freeDrawingBrush.color = this.brushColor;
  }

  deactivateDrawingMode() {
    this.canvas.isDrawingMode = false;
    this.drawingMode = false;
  }

  // Shape creation methods
  addShape(shapeType) {
    let shape;
    const centerX = this.canvas.width / 2;
    const centerY = this.canvas.height / 2;
    
    switch(shapeType) {
      case 'rectangle':
        shape = new fabric.Rect({
          left: centerX - 50,
          top: centerY - 25,
          width: 100,
          height: 50,
          fill: '#3b82f6',
          stroke: '#1e40af',
          strokeWidth: 2
        });
        break;
      case 'circle':
        shape = new fabric.Circle({
          left: centerX - 40,
          top: centerY - 40,
          radius: 40,
          fill: '#ef4444',
          stroke: '#dc2626',
          strokeWidth: 2
        });
        break;
      case 'triangle':
        shape = new fabric.Triangle({
          left: centerX - 40,
          top: centerY - 40,
          width: 80,
          height: 80,
          fill: '#10b981',
          stroke: '#059669',
          strokeWidth: 2
        });
        break;
      case 'line':
        shape = new fabric.Line([centerX - 50, centerY, centerX + 50, centerY], {
          stroke: '#6b7280',
          strokeWidth: 3
        });
        break;
    }
    
    if (shape) {
      this.canvas.add(shape);
      this.canvas.setActiveObject(shape);
      this.canvas.renderAll();
      this.saveHistory();
    }
  }

  // Advanced text methods
  showAdvancedTextEditor(existingText = null) {
    const modal = document.createElement('div');
    modal.className = 'advanced-text-modal';
    modal.innerHTML = `
      <div class="advanced-text-content">
        <div class="text-editor-header">
          <h3>${existingText ? 'Edit Text' : 'Add Text'}</h3>
          <button class="close-text-editor">×</button>
        </div>
        
        <div class="text-editor-body">
          <div class="text-input-section">
            <label>Text Content</label>
            <textarea class="advanced-text-input" placeholder="Enter your text...">${existingText ? existingText.text : ''}</textarea>
          </div>
          
          <div class="text-properties-grid">
            <div class="property-group">
              <label>Font Family</label>
              <select class="font-family-select">
                ${this.fonts.map(font => `<option value="${font}" ${existingText && existingText.fontFamily === font ? 'selected' : ''}>${font}</option>`).join('')}
              </select>
            </div>
            
            <div class="property-group">
              <label>Font Size</label>
              <input type="range" class="font-size-slider" min="8" max="200" value="${existingText ? existingText.fontSize : 30}">
              <span class="font-size-value">${existingText ? existingText.fontSize : 30}px</span>
            </div>
            
            <div class="property-group">
              <label>Font Weight</label>
              <select class="font-weight-select">
                <option value="normal" ${existingText && existingText.fontWeight === 'normal' ? 'selected' : ''}>Normal</option>
                <option value="bold" ${existingText && existingText.fontWeight === 'bold' ? 'selected' : ''}>Bold</option>
                <option value="lighter" ${existingText && existingText.fontWeight === 'lighter' ? 'selected' : ''}>Lighter</option>
                <option value="bolder" ${existingText && existingText.fontWeight === 'bolder' ? 'selected' : ''}>Bolder</option>
              </select>
            </div>
            
            <div class="property-group">
              <label>Color</label>
              <input type="color" class="text-color-picker" value="${existingText ? existingText.fill : '#000000'}">
            </div>
            
            <div class="property-group">
              <label>Text Align</label>
              <select class="text-align-select">
                <option value="left" ${existingText && existingText.textAlign === 'left' ? 'selected' : ''}>Left</option>
                <option value="center" ${existingText && existingText.textAlign === 'center' ? 'selected' : ''}>Center</option>
                <option value="right" ${existingText && existingText.textAlign === 'right' ? 'selected' : ''}>Right</option>
                <option value="justify" ${existingText && existingText.textAlign === 'justify' ? 'selected' : ''}>Justify</option>
              </select>
            </div>
            
            <div class="property-group">
              <label>Line Height</label>
              <input type="range" class="line-height-slider" min="0.5" max="3" step="0.1" value="${existingText ? existingText.lineHeight || 1.2 : 1.2}">
              <span class="line-height-value">${existingText ? existingText.lineHeight || 1.2 : 1.2}</span>
            </div>
            
            <div class="property-group">
              <label>Letter Spacing</label>
              <input type="range" class="letter-spacing-slider" min="-50" max="200" value="${existingText ? existingText.charSpacing || 0 : 0}">
              <span class="letter-spacing-value">${existingText ? existingText.charSpacing || 0 : 0}px</span>
            </div>
          </div>
          
          <div class="text-effects-section advanced-only">
            <h4>Text Effects</h4>
            <div class="effects-grid">
              <div class="effect-group">
                <label>Shadow</label>
                <input type="checkbox" class="shadow-enabled" ${existingText && existingText.shadow ? 'checked' : ''}>
                <input type="color" class="shadow-color" value="#000000">
                <input type="range" class="shadow-blur" min="0" max="20" value="5">
                <input type="range" class="shadow-offset-x" min="-20" max="20" value="3">
                <input type="range" class="shadow-offset-y" min="-20" max="20" value="3">
              </div>
              
              <div class="effect-group">
                <label>Stroke</label>
                <input type="checkbox" class="stroke-enabled">
                <input type="color" class="stroke-color" value="#000000">
                <input type="range" class="stroke-width" min="0" max="10" value="1">
              </div>
            </div>
          </div>
          
          <div class="text-actions">
            <button class="btn btn-primary apply-advanced-text">${existingText ? 'Update Text' : 'Add Text'}</button>
            <button class="btn btn-secondary cancel-advanced-text">Cancel</button>
          </div>
        </div>
      </div>
    `;
    
    document.body.appendChild(modal);
    
    // Event listeners for advanced text editor
    this.setupAdvancedTextEventListeners(modal, existingText);
  }

  setupAdvancedTextEventListeners(modal, existingText) {
    const closeBtn = modal.querySelector('.close-text-editor');
    const cancelBtn = modal.querySelector('.cancel-advanced-text');
    const applyBtn = modal.querySelector('.apply-advanced-text');
    
    const textInput = modal.querySelector('.advanced-text-input');
    const fontFamilySelect = modal.querySelector('.font-family-select');
    const fontSizeSlider = modal.querySelector('.font-size-slider');
    const fontSizeValue = modal.querySelector('.font-size-value');
    const fontWeightSelect = modal.querySelector('.font-weight-select');
    const textColorPicker = modal.querySelector('.text-color-picker');
    const textAlignSelect = modal.querySelector('.text-align-select');
    const lineHeightSlider = modal.querySelector('.line-height-slider');
    const lineHeightValue = modal.querySelector('.line-height-value');
    const letterSpacingSlider = modal.querySelector('.letter-spacing-slider');
    const letterSpacingValue = modal.querySelector('.letter-spacing-value');
    
    // Real-time preview updates
    fontSizeSlider.addEventListener('input', (e) => {
      fontSizeValue.textContent = e.target.value + 'px';
    });
    
    lineHeightSlider.addEventListener('input', (e) => {
      lineHeightValue.textContent = e.target.value;
    });
    
    letterSpacingSlider.addEventListener('input', (e) => {
      letterSpacingValue.textContent = e.target.value + 'px';
    });
    
    // Close modal
    const closeModal = () => {
      document.body.removeChild(modal);
    };
    
    closeBtn.addEventListener('click', closeModal);
    cancelBtn.addEventListener('click', closeModal);
    
    // Apply text
    applyBtn.addEventListener('click', () => {
      const textProps = {
        text: textInput.value,
        fontFamily: fontFamilySelect.value,
        fontSize: parseInt(fontSizeSlider.value),
        fontWeight: fontWeightSelect.value,
        fill: textColorPicker.value,
        textAlign: textAlignSelect.value,
        lineHeight: parseFloat(lineHeightSlider.value),
        charSpacing: parseInt(letterSpacingSlider.value)
      };
      
      // Add shadow if enabled
      const shadowEnabled = modal.querySelector('.shadow-enabled');
      if (shadowEnabled && shadowEnabled.checked) {
        textProps.shadow = {
          color: modal.querySelector('.shadow-color').value,
          blur: parseInt(modal.querySelector('.shadow-blur').value),
          offsetX: parseInt(modal.querySelector('.shadow-offset-x').value),
          offsetY: parseInt(modal.querySelector('.shadow-offset-y').value)
        };
      }
      
      // Add stroke if enabled
      const strokeEnabled = modal.querySelector('.stroke-enabled');
      if (strokeEnabled && strokeEnabled.checked) {
        textProps.stroke = modal.querySelector('.stroke-color').value;
        textProps.strokeWidth = parseInt(modal.querySelector('.stroke-width').value);
      }
      
      if (existingText) {
        // Update existing text
        existingText.set(textProps);
        this.canvas.renderAll();
      } else {
        // Create new text
        this.createAdvancedText(textProps);
      }
      
      closeModal();
      this.saveHistory();
    });
  }

  createAdvancedText(props) {
    const text = new fabric.Text(props.text, {
      ...props,
      left: this.clipBounds ? this.clipBounds.left + this.clipBounds.width / 2 : this.canvas.width / 2,
      top: this.clipBounds ? this.clipBounds.top + this.clipBounds.height / 2 : this.canvas.height / 2,
      originX: 'center',
      originY: 'center'
    });
    
    this.canvas.add(text);
    this.canvas.setActiveObject(text);
    this.ensureProperLayering();
    this.canvas.renderAll();
  }

  // Filter and effects methods
  applyImageFilters(obj, filters) {
    if (!obj || obj.type !== 'image') return;
    
    const fabricFilters = [];
    
    if (filters.brightness !== 0) {
      fabricFilters.push(new fabric.Image.filters.Brightness({
        brightness: filters.brightness / 100
      }));
    }
    
    if (filters.contrast !== 0) {
      fabricFilters.push(new fabric.Image.filters.Contrast({
        contrast: filters.contrast / 100
      }));
    }
    
    if (filters.saturation !== 0) {
      fabricFilters.push(new fabric.Image.filters.Saturation({
        saturation: filters.saturation / 100
      }));
    }
    
    if (filters.blur > 0) {
      fabricFilters.push(new fabric.Image.filters.Blur({
        blur: filters.blur / 10
      }));
    }
    
    if (filters.sepia) {
      fabricFilters.push(new fabric.Image.filters.Sepia());
    }
    
    if (filters.blackWhite) {
      fabricFilters.push(new fabric.Image.filters.Grayscale());
    }
    
    if (filters.vintage) {
      fabricFilters.push(new fabric.Image.filters.Vintage());
    }
    
    obj.filters = fabricFilters;
    obj.applyFilters();
    this.canvas.renderAll();
  }

  // Clipart and templates
  showClipartLibrary() {
    // Implementation for clipart library
    this.showNotification('Clipart library coming soon!', 'info');
  }

  showTemplatesLibrary() {
    // Implementation for templates library  
    this.showNotification('Templates library coming soon!', 'info');
  }

  // Export functionality
  exportDesign(format = 'png') {
    if (!this.canvas) return;
    
    const dataURL = this.canvas.toDataURL({
      format: format,
      quality: 1,
      multiplier: 2
    });
    
    const link = document.createElement('a');
    link.href = dataURL;
    link.download = `qstomize-design-${Date.now()}.${format}`;
    link.click();
    
    this.showNotification(`Design exported as ${format.toUpperCase()}`, 'success');
  }

  // Load required libraries (same as original)
  loadFabricJS() {
    return new Promise((resolve) => {
      if (window.fabric) {
        resolve();
        return;
      }

      const script = document.createElement('script');
      script.src = 'https://cdnjs.cloudflare.com/ajax/libs/fabric.js/5.3.0/fabric.min.js';
      script.onload = resolve;
      document.head.appendChild(script);
    });
  }

  loadCropperJS() {
    return new Promise((resolve) => {
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = 'https://cdnjs.cloudflare.com/ajax/libs/cropperjs/1.5.13/cropper.min.css';
      document.head.appendChild(link);

      const script = document.createElement('script');
      script.src = 'https://cdnjs.cloudflare.com/ajax/libs/cropperjs/1.5.13/cropper.min.js';
      script.onload = resolve;
      document.head.appendChild(script);
    });
  }

  loadCloudinaryWidget() {
    return new Promise((resolve) => {
      if (window.cloudinary) {
        resolve();
        return;
      }
      
      const script = document.createElement('script');
      script.src = 'https://widget.cloudinary.com/v2.0/global/all.js';
      script.onload = resolve;
      document.head.appendChild(script);
    });
  }

  // ... (rest of the methods from the original code, including all the mobile enhancements, 
  // canvas management, history management, save/load functionality, etc.)
  
  // Method to toggle advanced features visibility
  toggleAdvancedFeatures(show) {
    const advancedElements = document.querySelectorAll('.advanced-only');
    advancedElements.forEach(el => {
      el.style.display = show ? 'block' : 'none';
    });
  }

  // ... (include all other methods from the original comprehensive designer)
}

// Initialize the designer when DOM is ready
document.addEventListener('DOMContentLoaded', () => {
  const urlParams = new URLSearchParams(window.location.search);
  const editMode = urlParams.get('edit_design');
  const variantId = urlParams.get('variant');
  
  if (editMode === '1' && variantId) {
    setTimeout(() => {
      const customizeBtn = document.querySelector(`[data-variant="${variantId}"]`) || 
                          document.querySelector('#customize-button') ||
                          document.querySelector('.btn-customize-new');
      if (customizeBtn) {
        customizeBtn.click();
      }
    }, 500);
  }
  
  if (window.qstomizeDesignerConfig || window.currentDesignerVariants) {
    try {
      const config = {
        productId: window.qstomizeDesignerConfig?.productId,
        variantId: window.currentDesignerVariant?.id || window.qstomizeDesignerConfig?.variantId,
        variants: window.currentDesignerVariants || window.qstomizeDesignerConfig?.variants || []
      };
      window.qstomizeDesigner = new QstomizeDesigner(config);
    } catch (error) {
      console.error('Error initializing Qstomize designer:', error);
    }
  }
});

// Make constructor available globally
window.QstomizeDesigner = QstomizeDesigner;

} // End of duplicate prevention wrapper