# 🎨 Qstomize Design App

A comprehensive design tool for Shopify like Zakeke with bulk pricing functionality. This app provides advanced canvas-based design capabilities, volume discounts, mobile optimization, and cloud storage integration.

## ✨ Features

### 🖌️ Design Tools
- **Advanced Canvas Editor**: Fabric.js-based editor with layers, history, and advanced controls
- **Simple & Advanced Modes**: Toggle between basic and professional design interfaces  
- **Text Tools**: Advanced typography with effects, shadows, and curved text
- **Image Upload & Editing**: Crop, filters, effects, and optimization
- **Drawing Tools**: Pen, marker, spray brush with customizable settings
- **Shapes & Elements**: Rectangles, circles, lines, and custom shapes
- **Templates**: Pre-made designs and layouts
- **Layers Management**: Visual layer panel with reordering and visibility controls

### 💰 Bulk Pricing System
- **Volume Discounts**: Automatic tier-based pricing
- **Custom Product Pricing**: Enhanced pricing for designed products
- **Loyalty Multipliers**: Additional discounts for returning customers
- **Real-time Calculations**: Live pricing updates based on quantity

### 📱 Mobile Optimization
- **Responsive Design**: Fully optimized for mobile devices
- **Touch Gestures**: Pinch-to-zoom, drag, and touch controls
- **Mobile Toolbar**: Compact 4-column layout for mobile
- **Properties Panel**: Bottom sheet interface for mobile editing

### ☁️ Cloud Integration
- **Cloudinary Storage**: Automatic image optimization and CDN delivery
- **Design Persistence**: Save and load designs across sessions
- **Preview Generation**: High-quality preview images for orders

## 🚀 Quick Deploy

### Deploy to Heroku

[![Deploy](https://www.herokucdn.com/deploy/button.svg)](https://heroku.com/deploy?template=https://github.com/your-username/qstomize-design-app)

### Deploy to Vercel

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https://github.com/your-username/qstomize-design-app)

## 📋 Prerequisites

- Node.js 18+ 
- PostgreSQL database
- Shopify Partner account
- Cloudinary account
- Git

## 🛠️ Installation & Setup

### 1. Clone the Repository

```bash
git clone https://github.com/your-username/qstomize-design-app.git
cd qstomize-design-app
npm install
```

### 2. Environment Setup

Copy the environment example and fill in your credentials:

```bash
cp .env.example .env
```

Edit `.env` with your configuration:

```env
# Shopify App Configuration
SHOPIFY_API_KEY=your_shopify_api_key_here
SHOPIFY_API_SECRET=your_shopify_api_secret_here
SHOPIFY_APP_URL=https://your-app-name.herokuapp.com

# Database
DATABASE_URL=postgresql://user:password@localhost:5432/qstomize_design_app

# Cloudinary Configuration  
CLOUDINARY_CLOUD_NAME=your_cloudinary_cloud_name
CLOUDINARY_API_KEY=your_cloudinary_api_key
CLOUDINARY_API_SECRET=your_cloudinary_api_secret
```

### 3. Database Setup

```bash
# Generate Prisma client
npx prisma generate

# Run database migrations
npx prisma migrate deploy

# (Optional) Seed with sample data
npx prisma db seed
```

### 4. Shopify App Configuration

1. Create a new app in your Shopify Partner dashboard
2. Set the app URL to your deployment URL  
3. Configure the required scopes:
   ```
   read_products,write_products,read_orders,write_orders,read_customers,write_customers,read_files,write_files,read_discounts,write_discounts
   ```
4. Set up webhooks for:
   - `orders/create`
   - `orders/updated` 
   - `orders/fulfilled`
   - `app/uninstalled`

## 🚢 Deployment Commands

### Heroku Deployment

```bash
# Login to Heroku
heroku login

# Create new Heroku app
heroku create your-qstomize-app-name

# Add PostgreSQL addon
heroku addons:create heroku-postgresql:mini

# Add Redis addon  
heroku addons:create heroku-redis:mini

# Set environment variables
heroku config:set SHOPIFY_API_KEY=your_api_key
heroku config:set SHOPIFY_API_SECRET=your_api_secret
heroku config:set SHOPIFY_APP_URL=https://your-qstomize-app-name.herokuapp.com
heroku config:set CLOUDINARY_CLOUD_NAME=your_cloud_name
heroku config:set CLOUDINARY_API_KEY=your_api_key
heroku config:set CLOUDINARY_API_SECRET=your_api_secret
heroku config:set SESSION_SECRET=$(openssl rand -base64 32)
heroku config:set NODE_ENV=production

# Deploy to Heroku
git add .
git commit -m "Initial deployment"
git push heroku main

# Run database migrations
heroku run npx prisma migrate deploy
```

### Vercel Deployment

```bash
# Install Vercel CLI
npm i -g vercel

# Deploy to Vercel
vercel

# Set environment variables in Vercel dashboard or via CLI:
vercel env add SHOPIFY_API_KEY
vercel env add SHOPIFY_API_SECRET
vercel env add DATABASE_URL
vercel env add CLOUDINARY_CLOUD_NAME
vercel env add CLOUDINARY_API_KEY
vercel env add CLOUDINARY_API_SECRET

# Deploy to production
vercel --prod
```

### Docker Deployment

```bash
# Build Docker image
docker build -t qstomize-design-app .

# Run with Docker Compose (includes PostgreSQL and Redis)
docker-compose up -d

# Or run individual container
docker run -p 3000:3000 \
  -e SHOPIFY_API_KEY=your_key \
  -e SHOPIFY_API_SECRET=your_secret \
  -e DATABASE_URL=your_database_url \
  qstomize-design-app
```

### Shopify CLI Deployment

```bash
# Install Shopify CLI
npm install -g @shopify/cli @shopify/theme

# Initialize Shopify app (if not already done)
shopify app init

# Configure app settings
shopify app info

# Deploy to Shopify
shopify app deploy

# Set up development environment
shopify app dev
```

## 🔧 Configuration

### Shopify App Settings

In your `shopify.app.toml`:

```toml
name = "qstomize-design-app"
client_id = "your-client-id-here"
application_url = "https://your-app-url.herokuapp.com"
embedded = true

[access_scopes]
scopes = "write_products,read_products,write_orders,read_orders,write_customers,read_customers,write_inventory,read_inventory,write_files,read_files,write_checkouts,read_checkouts,write_discounts,read_discounts"

[webhooks]
api_version = "2024-01"
```

### Database Configuration

The app uses PostgreSQL with Prisma ORM. The schema includes:

- **Shops**: Store installation data
- **Products & Variants**: Design configuration
- **Designs**: Customer creations with canvas data
- **Templates**: Pre-made design templates
- **Orders & OrderItems**: Custom design orders
- **DiscountCodes**: Volume pricing discounts
- **Analytics**: Usage metrics and insights

### Cloudinary Setup

1. Create a Cloudinary account
2. Get your cloud name, API key, and API secret
3. Create an upload preset named `qstomize_designs`
4. Configure auto-optimization and format conversion

## 📚 API Documentation

### Design API Endpoints

```bash
# Save a design
POST /api/design/save
Content-Type: application/json
{
  "name": "My Design",
  "canvasData": {...},
  "previewDataUrl": "data:image/png;base64,...",
  "productId": "123",
  "variantId": "456"
}

# Load a design  
GET /api/design/{designId}

# List designs
GET /api/design/list/{sessionId}?type=session

# Upload image
POST /api/design/upload-image
Content-Type: multipart/form-data
FormData: image file

# Get templates
GET /api/design/templates/{category}

# Get product configuration
GET /api/design/product/{productId}/config
```

### Discount API Endpoints

```bash
# Create volume discount
POST /api/discounts/create-discount
Content-Type: application/json
{
  "percentage": 15,
  "cartToken": "abc123",
  "lineItems": [...],
  "shopDomain": "shop.myshopify.com"
}

# Get volume rules
GET /api/discounts/volume-rules/{productId}/{variantId}

# Create volume rule
POST /api/discounts/volume-rules
Content-Type: application/json
{
  "name": "Volume Discount Rule",
  "productId": "123",
  "tiers": [
    {"min_quantity": 10, "discount_type": "percentage", "discount_value": 10},
    {"min_quantity": 25, "discount_type": "percentage", "discount_value": 20}
  ]
}
```

## 🔍 Testing

```bash
# Run tests
npm test

# Run with coverage
npm run test:coverage

# E2E tests
npm run test:e2e

# Lint code
npm run lint

# Format code
npm run format
```

## 📈 Monitoring & Analytics

The app includes built-in analytics tracking:

- Design creation and completion rates
- Template usage statistics  
- Revenue metrics and discount impact
- Performance monitoring
- Error tracking with detailed logs

Access analytics via `/api/analytics` endpoints or the admin dashboard.

## 🛡️ Security Features

- **CSRF Protection**: Built-in CSRF token validation
- **Webhook Verification**: Shopify webhook signature verification
- **Input Validation**: Comprehensive request validation
- **Rate Limiting**: API rate limiting to prevent abuse  
- **CORS Configuration**: Properly configured CORS headers
- **Session Security**: Secure session management

## 🔄 Webhooks

The app handles these Shopify webhooks:

- `app/uninstalled` - Clean up data when app is uninstalled
- `orders/create` - Process orders with custom designs
- `orders/updated` - Update order status
- `orders/fulfilled` - Mark designs as shipped
- `products/update` - Sync product data
- `customers/data_request` - GDPR data requests
- `customers/redact` - GDPR data deletion
- `shop/redact` - Complete shop data deletion

## 🆘 Troubleshooting

### Common Issues

**Design tool not loading:**
- Check browser console for JavaScript errors
- Ensure Fabric.js and other dependencies are loaded
- Verify CORS configuration for API requests

**Images not uploading:**
- Verify Cloudinary credentials in environment variables
- Check file size limits (50MB max)
- Ensure proper image formats (jpg, png, webp)

**Database connection errors:**
- Verify DATABASE_URL format and credentials
- Check if database migrations have been run
- Ensure PostgreSQL service is running

**Webhook failures:**
- Verify webhook URLs in Shopify partner dashboard
- Check webhook signature verification
- Review webhook logs in app dashboard

### Debug Mode

Enable debug logging:

```bash
DEBUG=qstomize:* npm start
```

### Support

- 📧 Email: support@qstomize.com
- 💬 Discord: [Join our community](https://discord.gg/qstomize)
- 📚 Documentation: [Full docs](https://docs.qstomize.com)
- 🐛 Issues: [GitHub Issues](https://github.com/your-username/qstomize-design-app/issues)

## 📄 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## 🙏 Acknowledgments

- [Fabric.js](http://fabricjs.com/) - Powerful canvas library
- [Shopify](https://shopify.dev/) - E-commerce platform APIs  
- [Cloudinary](https://cloudinary.com/) - Image optimization and CDN
- [Prisma](https://prisma.io/) - Database ORM
- [Heroku](https://heroku.com/) - Cloud platform

---

Built with ❤️ by the Qstomize team