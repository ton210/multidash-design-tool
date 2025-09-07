// ========================================
// DESIGN API ROUTES - COMPREHENSIVE DESIGN TOOL
// ========================================

import express from 'express';
import { prisma } from '../../prisma/db.js';
import { v2 as cloudinary } from 'cloudinary';
import multer from 'multer';
import { trackUsage, enforceLimit, usageHelpers } from '../middleware/billing.js';
import sharp from 'sharp';

const router = express.Router();

// Configure Cloudinary
cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

// Configure multer for file uploads
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 50 * 1024 * 1024, // 50MB limit
  },
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith('image/')) {
      cb(null, true);
    } else {
      cb(new Error('Only image files are allowed'), false);
    }
  }
});

// ========================================
// DESIGN MANAGEMENT
// ========================================

// Save a design
router.post('/save', enforceLimit('design_creation', 'Design creation limit reached. Please upgrade your plan.'), async (req, res) => {
  try {
    const {
      name,
      canvasData,
      previewDataUrl,
      productId,
      variantId,
      customerId,
      customerEmail,
      sessionId,
      elementCount,
      hasText,
      hasImages
    } = req.body;

    if (!canvasData) {
      return res.status(400).json({ error: 'Canvas data is required' });
    }

    // Upload preview to Cloudinary
    let previewUrl = null;
    let thumbnailUrl = null;

    if (previewDataUrl) {
      try {
        // Upload full preview
        const previewUpload = await cloudinary.uploader.upload(previewDataUrl, {
          folder: 'qstomize-designs/previews',
          resource_type: 'image',
          format: 'webp',
          quality: 'auto:good',
          transformation: [
            { width: 800, height: 800, crop: 'limit' }
          ]
        });
        previewUrl = previewUpload.secure_url;

        // Generate thumbnail
        const thumbnailUpload = await cloudinary.uploader.upload(previewDataUrl, {
          folder: 'qstomize-designs/thumbnails',
          resource_type: 'image',
          format: 'webp',
          quality: 'auto:eco',
          transformation: [
            { width: 200, height: 200, crop: 'limit' }
          ]
        });
        thumbnailUrl = thumbnailUpload.secure_url;
      } catch (uploadError) {
        console.error('Cloudinary upload error:', uploadError);
        // Continue without preview if upload fails
      }
    }

    // Calculate complexity
    const complexity = calculateDesignComplexity(elementCount, hasText, hasImages);

    // Save to database
    const design = await prisma.design.create({
      data: {
        name,
        canvasData,
        previewUrl: previewUrl || '',
        thumbnailUrl,
        shopId: req.shopId, // Assume shopId is set by middleware
        productId,
        variantId,
        customerId: customerId ? BigInt(customerId) : null,
        customerEmail,
        sessionId,
        elementCount: elementCount || 0,
        hasText: hasText || false,
        hasImages: hasImages || false,
        complexity,
        status: 'saved'
      }
    });

    res.json({
      success: true,
      design: {
        id: design.id,
        name: design.name,
        previewUrl: design.previewUrl,
        thumbnailUrl: design.thumbnailUrl,
        createdAt: design.createdAt
      }
    });

  } catch (error) {
    console.error('Save design error:', error);
    res.status(500).json({ 
      error: 'Failed to save design', 
      message: error.message 
    });
  }
});

// Load a design
router.get('/:designId', async (req, res) => {
  try {
    const { designId } = req.params;

    const design = await prisma.design.findUnique({
      where: { id: designId },
      include: {
        product: {
          select: { title: true, handle: true }
        },
        variant: {
          select: { title: true, sku: true }
        }
      }
    });

    if (!design) {
      return res.status(404).json({ error: 'Design not found' });
    }

    res.json({
      success: true,
      design: {
        id: design.id,
        name: design.name,
        canvasData: design.canvasData,
        previewUrl: design.previewUrl,
        thumbnailUrl: design.thumbnailUrl,
        product: design.product,
        variant: design.variant,
        complexity: design.complexity,
        createdAt: design.createdAt,
        updatedAt: design.updatedAt
      }
    });

  } catch (error) {
    console.error('Load design error:', error);
    res.status(500).json({ 
      error: 'Failed to load design', 
      message: error.message 
    });
  }
});

// List designs for a customer/session
router.get('/list/:identifier', async (req, res) => {
  try {
    const { identifier } = req.params;
    const { type = 'session' } = req.query; // 'session', 'customer', or 'shop'

    let whereClause = { shopId: req.shopId };

    if (type === 'customer') {
      whereClause.customerId = BigInt(identifier);
    } else if (type === 'session') {
      whereClause.sessionId = identifier;
    }

    const designs = await prisma.design.findMany({
      where: whereClause,
      select: {
        id: true,
        name: true,
        previewUrl: true,
        thumbnailUrl: true,
        complexity: true,
        status: true,
        createdAt: true,
        updatedAt: true,
        product: {
          select: { title: true, handle: true }
        }
      },
      orderBy: { updatedAt: 'desc' },
      take: 50
    });

    res.json({
      success: true,
      designs
    });

  } catch (error) {
    console.error('List designs error:', error);
    res.status(500).json({ 
      error: 'Failed to list designs', 
      message: error.message 
    });
  }
});

// Delete a design
router.delete('/:designId', async (req, res) => {
  try {
    const { designId } = req.params;

    const design = await prisma.design.findUnique({
      where: { id: designId },
      select: { previewUrl: true, thumbnailUrl: true }
    });

    if (!design) {
      return res.status(404).json({ error: 'Design not found' });
    }

    // Delete from Cloudinary
    if (design.previewUrl) {
      try {
        const publicId = design.previewUrl.split('/').slice(-2).join('/').split('.')[0];
        await cloudinary.uploader.destroy(`qstomize-designs/previews/${publicId}`);
      } catch (cloudinaryError) {
        console.warn('Failed to delete preview from Cloudinary:', cloudinaryError);
      }
    }

    if (design.thumbnailUrl) {
      try {
        const publicId = design.thumbnailUrl.split('/').slice(-2).join('/').split('.')[0];
        await cloudinary.uploader.destroy(`qstomize-designs/thumbnails/${publicId}`);
      } catch (cloudinaryError) {
        console.warn('Failed to delete thumbnail from Cloudinary:', cloudinaryError);
      }
    }

    // Delete from database
    await prisma.design.delete({
      where: { id: designId }
    });

    res.json({ success: true });

  } catch (error) {
    console.error('Delete design error:', error);
    res.status(500).json({ 
      error: 'Failed to delete design', 
      message: error.message 
    });
  }
});

// ========================================
// IMAGE UPLOAD & PROCESSING
// ========================================

// Upload user images
router.post('/upload-image', trackUsage('image_upload'), upload.single('image'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No image file provided' });
    }

    const { filename, optimize = true } = req.body;

    // Process image with Sharp for optimization
    let processedBuffer = req.file.buffer;
    
    if (optimize === 'true') {
      processedBuffer = await sharp(req.file.buffer)
        .jpeg({ quality: 90, progressive: true })
        .png({ quality: 90, progressive: true })
        .webp({ quality: 90 })
        .toBuffer();
    }

    // Upload to Cloudinary
    const result = await new Promise((resolve, reject) => {
      cloudinary.uploader.upload_stream(
        {
          folder: 'qstomize-designs/user-uploads',
          resource_type: 'image',
          format: 'webp',
          quality: 'auto:good',
          transformation: [
            { width: 2000, height: 2000, crop: 'limit' }, // Max size
            { quality: 'auto:good' },
            { fetch_format: 'auto' }
          ]
        },
        (error, result) => {
          if (error) reject(error);
          else resolve(result);
        }
      ).end(processedBuffer);
    });

    res.json({
      success: true,
      url: result.secure_url,
      publicId: result.public_id,
      width: result.width,
      height: result.height,
      format: result.format,
      bytes: result.bytes
    });

  } catch (error) {
    console.error('Image upload error:', error);
    res.status(500).json({ 
      error: 'Failed to upload image', 
      message: error.message 
    });
  }
});

// Upload design preview (from canvas)
router.post('/upload-preview', async (req, res) => {
  try {
    const { imageData, designId, filename } = req.body;

    if (!imageData) {
      return res.status(400).json({ error: 'Image data is required' });
    }

    // Upload to Cloudinary
    const result = await cloudinary.uploader.upload(imageData, {
      folder: 'qstomize-designs/previews',
      public_id: filename || `preview-${Date.now()}`,
      resource_type: 'image',
      format: 'webp',
      quality: 'auto:good',
      transformation: [
        { width: 800, height: 800, crop: 'limit' }
      ]
    });

    // Update design in database if designId provided
    if (designId) {
      await prisma.design.update({
        where: { id: designId },
        data: { previewUrl: result.secure_url }
      });
    }

    res.json({
      success: true,
      url: result.secure_url,
      publicId: result.public_id
    });

  } catch (error) {
    console.error('Preview upload error:', error);
    res.status(500).json({ 
      error: 'Failed to upload preview', 
      message: error.message 
    });
  }
});

// ========================================
// TEMPLATE MANAGEMENT
// ========================================

// Get templates
router.get('/templates/:category?', enforceLimit('premium_templates', 'Premium templates require Professional or Enterprise plan.'), async (req, res) => {
  try {
    const { category } = req.params;
    const { productId, limit = 20 } = req.query;

    let whereClause = {
      shopId: req.shopId,
      isActive: true
    };

    if (category && category !== 'all') {
      whereClause.category = category;
    }

    if (productId) {
      whereClause.OR = [
        { productId },
        { productId: null } // Global templates
      ];
    }

    const templates = await prisma.template.findMany({
      where: whereClause,
      select: {
        id: true,
        name: true,
        description: true,
        category: true,
        previewUrl: true,
        thumbnailUrl: true,
        isPremium: true,
        price: true,
        usageCount: true,
        createdAt: true
      },
      orderBy: [
        { isPremium: 'desc' },
        { usageCount: 'desc' },
        { createdAt: 'desc' }
      ],
      take: parseInt(limit)
    });

    res.json({
      success: true,
      templates
    });

  } catch (error) {
    console.error('Get templates error:', error);
    res.status(500).json({ 
      error: 'Failed to get templates', 
      message: error.message 
    });
  }
});

// Get template data for loading
router.get('/template/:templateId', async (req, res) => {
  try {
    const { templateId } = req.params;

    const template = await prisma.template.findUnique({
      where: { id: templateId }
    });

    if (!template) {
      return res.status(404).json({ error: 'Template not found' });
    }

    // Increment usage count
    await prisma.template.update({
      where: { id: templateId },
      data: { usageCount: { increment: 1 } }
    });

    res.json({
      success: true,
      template: {
        id: template.id,
        name: template.name,
        canvasData: template.canvasData,
        category: template.category,
        isPremium: template.isPremium,
        price: template.price
      }
    });

  } catch (error) {
    console.error('Get template error:', error);
    res.status(500).json({ 
      error: 'Failed to get template', 
      message: error.message 
    });
  }
});

// ========================================
// PRODUCT CONFIGURATION
// ========================================

// Get product design configuration
router.get('/product/:productId/config', async (req, res) => {
  try {
    const { productId } = req.params;

    const product = await prisma.product.findFirst({
      where: {
        productId: BigInt(productId),
        shopId: req.shopId
      },
      include: {
        variants: {
          select: {
            id: true,
            variantId: true,
            title: true,
            designData: true,
            volumeTiers: true
          }
        }
      }
    });

    if (!product) {
      return res.status(404).json({ error: 'Product not found' });
    }

    res.json({
      success: true,
      product: {
        id: product.id,
        productId: product.productId.toString(),
        title: product.title,
        designConfig: product.designConfig,
        pricingRules: product.pricingRules,
        variants: product.variants.map(v => ({
          ...v,
          variantId: v.variantId.toString()
        }))
      }
    });

  } catch (error) {
    console.error('Get product config error:', error);
    res.status(500).json({ 
      error: 'Failed to get product configuration', 
      message: error.message 
    });
  }
});

// Update product design configuration
router.put('/product/:productId/config', async (req, res) => {
  try {
    const { productId } = req.params;
    const { designConfig, pricingRules, variants } = req.body;

    // Update product
    const product = await prisma.product.upsert({
      where: {
        productId: BigInt(productId)
      },
      create: {
        productId: BigInt(productId),
        title: req.body.title || 'Custom Product',
        handle: req.body.handle || 'custom-product',
        shopId: req.shopId,
        designConfig,
        pricingRules
      },
      update: {
        designConfig,
        pricingRules
      }
    });

    // Update variants if provided
    if (variants && Array.isArray(variants)) {
      for (const variantData of variants) {
        await prisma.productVariant.upsert({
          where: {
            variantId: BigInt(variantData.variantId)
          },
          create: {
            variantId: BigInt(variantData.variantId),
            title: variantData.title,
            sku: variantData.sku,
            price: variantData.price,
            designData: variantData.designData,
            volumeTiers: variantData.volumeTiers,
            productId: product.id
          },
          update: {
            title: variantData.title,
            designData: variantData.designData,
            volumeTiers: variantData.volumeTiers
          }
        });
      }
    }

    res.json({
      success: true,
      message: 'Product configuration updated'
    });

  } catch (error) {
    console.error('Update product config error:', error);
    res.status(500).json({ 
      error: 'Failed to update product configuration', 
      message: error.message 
    });
  }
});

// ========================================
// ANALYTICS
// ========================================

// Track design events
router.post('/analytics/event', async (req, res) => {
  try {
    const { event, data } = req.body;

    // Log the event
    await prisma.appLog.create({
      data: {
        shopId: req.shopId,
        level: 'info',
        message: `Design event: ${event}`,
        context: {
          event,
          data,
          timestamp: new Date().toISOString()
        },
        userId: req.body.customerId?.toString(),
        sessionId: req.body.sessionId,
        ip: req.ip,
        userAgent: req.get('User-Agent')
      }
    });

    // Update analytics for today
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const updateData = {};
    
    switch (event) {
      case 'design_created':
        updateData.designsCreated = { increment: 1 };
        break;
      case 'design_completed':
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
            date: today
          }
        },
        create: {
          shopId: req.shopId,
          date: today,
          ...updateData
        },
        update: updateData
      });
    }

    res.json({ success: true });

  } catch (error) {
    console.error('Analytics event error:', error);
    res.status(500).json({ 
      error: 'Failed to track event', 
      message: error.message 
    });
  }
});

// Helper function to calculate design complexity
function calculateDesignComplexity(elementCount, hasText, hasImages) {
  let score = 0;
  
  if (elementCount > 5) score += 2;
  else if (elementCount > 2) score += 1;
  
  if (hasText) score += 1;
  if (hasImages) score += 1;
  
  if (score >= 4) return 'complex';
  if (score >= 2) return 'medium';
  return 'simple';
}

export default router;