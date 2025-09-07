# 🚀 Qstomize Design App - Deployment Guide

This comprehensive guide covers deploying the Qstomize Design App across multiple platforms including Heroku, Vercel, and using Shopify CLI.

## 📋 Pre-Deployment Checklist

- [ ] Shopify Partner account created
- [ ] Cloudinary account set up with upload preset
- [ ] PostgreSQL database available  
- [ ] Environment variables configured
- [ ] Domain/subdomain ready (if using custom domain)
- [ ] SSL certificate configured
- [ ] Git repository initialized

## 🔑 Environment Variables Setup

Create these environment variables in your deployment platform:

```bash
# Required Variables
SHOPIFY_API_KEY=your_shopify_api_key
SHOPIFY_API_SECRET=your_shopify_api_secret
SHOPIFY_APP_URL=https://your-app-domain.com
DATABASE_URL=postgresql://user:pass@host:5432/db
CLOUDINARY_CLOUD_NAME=your_cloud_name
CLOUDINARY_API_KEY=your_cloudinary_key
CLOUDINARY_API_SECRET=your_cloudinary_secret
SESSION_SECRET=your_random_session_secret

# Optional Variables
NODE_ENV=production
SCOPES=read_products,write_products,read_orders,write_orders,read_customers,write_customers,read_files,write_files,read_discounts,write_discounts
ENABLE_ADVANCED_FEATURES=true
ENABLE_BULK_PRICING=true
REDIS_URL=redis://localhost:6379
SENTRY_DSN=your_sentry_dsn
```

## 🌊 Heroku Deployment

### Method 1: One-Click Deploy

[![Deploy](https://www.herokucdn.com/deploy/button.svg)](https://heroku.com/deploy)

### Method 2: Manual Deployment

```bash
# 1. Install Heroku CLI
# Download from https://devcenter.heroku.com/articles/heroku-cli

# 2. Login to Heroku
heroku login

# 3. Create new Heroku app
heroku create your-qstomize-app --region us

# 4. Add required addons
heroku addons:create heroku-postgresql:mini -a your-qstomize-app
heroku addons:create heroku-redis:mini -a your-qstomize-app

# 5. Set environment variables
heroku config:set SHOPIFY_API_KEY="your_api_key" -a your-qstomize-app
heroku config:set SHOPIFY_API_SECRET="your_api_secret" -a your-qstomize-app
heroku config:set SHOPIFY_APP_URL="https://your-qstomize-app.herokuapp.com" -a your-qstomize-app
heroku config:set CLOUDINARY_CLOUD_NAME="your_cloud_name" -a your-qstomize-app
heroku config:set CLOUDINARY_API_KEY="your_cloudinary_key" -a your-qstomize-app
heroku config:set CLOUDINARY_API_SECRET="your_cloudinary_secret" -a your-qstomize-app
heroku config:set SESSION_SECRET="$(openssl rand -base64 32)" -a your-qstomize-app
heroku config:set NODE_ENV="production" -a your-qstomize-app

# 6. Deploy the code
git add .
git commit -m "Initial Heroku deployment"
git push heroku main

# 7. Run database migrations
heroku run npx prisma migrate deploy -a your-qstomize-app

# 8. Scale the application
heroku ps:scale web=1 -a your-qstomize-app

# 9. Check application status
heroku logs --tail -a your-qstomize-app
```

### Heroku Configuration Files

The app includes these Heroku-specific files:

- `Procfile` - Defines process types
- `app.json` - App metadata and configuration
- `package.json` - Dependencies and scripts

## ▲ Vercel Deployment

### Method 1: One-Click Deploy

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https://github.com/your-username/qstomize-design-app)

### Method 2: Vercel CLI

```bash
# 1. Install Vercel CLI
npm i -g vercel

# 2. Deploy to Vercel
vercel

# Follow the prompts:
# ? Set up and deploy "~/qstomize-design-app"? [Y/n] y
# ? Which scope do you want to deploy to? Your Personal Account
# ? Link to existing project? [y/N] n
# ? What's your project's name? qstomize-design-app
# ? In which directory is your code located? ./

# 3. Set environment variables via CLI or dashboard
vercel env add SHOPIFY_API_KEY
# Enter value when prompted

vercel env add SHOPIFY_API_SECRET
vercel env add DATABASE_URL
vercel env add CLOUDINARY_CLOUD_NAME
vercel env add CLOUDINARY_API_KEY
vercel env add CLOUDINARY_API_SECRET
vercel env add SESSION_SECRET

# 4. Deploy to production
vercel --prod

# 5. Set up database (if using Vercel Postgres)
vercel env add DATABASE_URL
vercel run npx prisma migrate deploy
```

### Vercel Configuration

The app includes `vercel.json` with proper configuration:

- API routes routing
- Environment variables
- Headers configuration
- Redirects setup

## 🛍️ Shopify CLI Deployment

### Prerequisites

```bash
# Install Shopify CLI
npm install -g @shopify/cli @shopify/theme

# Or using Homebrew (macOS)
brew tap shopify/shopify
brew install shopify-cli
```

### App Setup with Shopify CLI

```bash
# 1. Initialize Shopify app structure
shopify app init qstomize-design-app

# 2. Navigate to app directory
cd qstomize-design-app

# 3. Configure app settings
shopify app info

# 4. Generate app credentials (if needed)
shopify app generate

# 5. Set up development environment
shopify app dev

# This will:
# - Start local development server
# - Create ngrok tunnel
# - Set up app URLs automatically
# - Configure webhooks

# 6. Deploy to Shopify
shopify app deploy
```

### App Configuration

Update `shopify.app.toml`:

```toml
name = "qstomize-design-app"
client_id = "your-client-id"
application_url = "https://your-deployed-app.herokuapp.com"
embedded = true

[access_scopes]
scopes = "read_products,write_products,read_orders,write_orders,read_customers,write_customers,read_files,write_files,read_discounts,write_discounts"

[auth]
redirect_urls = [
  "https://your-deployed-app.herokuapp.com/auth/callback",
  "https://your-deployed-app.herokuapp.com/auth/shopify/callback"
]

[webhooks]
api_version = "2024-01"

[[extensions]]
name = "qstomize-theme-extension"
type = "theme_app_extension"
```

## 🐳 Docker Deployment

### Local Development with Docker

```bash
# 1. Clone repository
git clone https://github.com/your-username/qstomize-design-app.git
cd qstomize-design-app

# 2. Copy environment file
cp .env.example .env
# Edit .env with your configuration

# 3. Build and run with Docker Compose
docker-compose up -d

# 4. Run database migrations
docker-compose exec app npx prisma migrate deploy

# 5. Check logs
docker-compose logs -f app
```

### Production Docker Deployment

```bash
# 1. Build production image
docker build -t qstomize-design-app:latest .

# 2. Tag for registry (e.g., Docker Hub)
docker tag qstomize-design-app:latest yourusername/qstomize-design-app:latest

# 3. Push to registry
docker push yourusername/qstomize-design-app:latest

# 4. Deploy to production server
docker run -d \
  --name qstomize-app \
  -p 3000:3000 \
  -e SHOPIFY_API_KEY=your_key \
  -e SHOPIFY_API_SECRET=your_secret \
  -e DATABASE_URL=your_database_url \
  -e CLOUDINARY_CLOUD_NAME=your_cloud \
  -e CLOUDINARY_API_KEY=your_key \
  -e CLOUDINARY_API_SECRET=your_secret \
  yourusername/qstomize-design-app:latest
```

## ☁️ AWS/Google Cloud Deployment

### AWS ECS Deployment

```bash
# 1. Install AWS CLI and configure
aws configure

# 2. Create ECS cluster
aws ecs create-cluster --cluster-name qstomize-cluster

# 3. Build and push to ECR
aws ecr create-repository --repository-name qstomize-design-app
docker build -t qstomize-design-app .
docker tag qstomize-design-app:latest 123456789012.dkr.ecr.us-east-1.amazonaws.com/qstomize-design-app:latest
aws ecr get-login-password --region us-east-1 | docker login --username AWS --password-stdin 123456789012.dkr.ecr.us-east-1.amazonaws.com
docker push 123456789012.dkr.ecr.us-east-1.amazonaws.com/qstomize-design-app:latest

# 4. Create task definition and service (use AWS Console or CLI)
```

### Google Cloud Run Deployment

```bash
# 1. Install Google Cloud CLI
gcloud auth login
gcloud config set project your-project-id

# 2. Build and deploy
gcloud builds submit --tag gcr.io/your-project-id/qstomize-design-app

gcloud run deploy qstomize-design-app \
  --image gcr.io/your-project-id/qstomize-design-app \
  --platform managed \
  --region us-central1 \
  --allow-unauthenticated \
  --set-env-vars SHOPIFY_API_KEY=your_key,SHOPIFY_API_SECRET=your_secret
```

## 🔧 Post-Deployment Configuration

### 1. Shopify App Settings

Update your Shopify app in the Partner Dashboard:

```
App URL: https://your-deployed-app.com
Allowed redirection URLs:
  - https://your-deployed-app.com/auth/callback  
  - https://your-deployed-app.com/auth/shopify/callback

Webhooks:
  - app/uninstalled -> https://your-deployed-app.com/api/webhooks/app/uninstalled
  - orders/create -> https://your-deployed-app.com/api/webhooks/orders/create
  - orders/updated -> https://your-deployed-app.com/api/webhooks/orders/updated
```

### 2. Database Setup

```bash
# Run migrations
npx prisma migrate deploy

# Generate Prisma client
npx prisma generate

# (Optional) Seed with sample data
npx prisma db seed
```

### 3. Cloudinary Configuration

1. Create upload preset: `qstomize_designs`
2. Enable auto-optimization
3. Set up transformation chains
4. Configure security settings

### 4. SSL Certificate

Ensure SSL is properly configured:

```bash
# Test SSL
curl -I https://your-app-domain.com

# Check certificate
openssl s_client -connect your-app-domain.com:443
```

## 🔍 Verification & Testing

### Health Checks

```bash
# Application health
curl https://your-app-domain.com/health

# Database connectivity
curl https://your-app-domain.com/api/health/db

# Shopify API connectivity
curl https://your-app-domain.com/api/health/shopify
```

### Load Testing

```bash
# Install artillery
npm install -g artillery

# Run load tests
artillery run load-test.yml
```

### End-to-End Testing

```bash
# Run E2E tests against deployed app
DEPLOYED_APP_URL=https://your-app-domain.com npm run test:e2e
```

## 📊 Monitoring & Logging

### Application Monitoring

Set up monitoring with:

```bash
# Sentry for error tracking
SENTRY_DSN=your_sentry_dsn

# New Relic for performance
NEW_RELIC_LICENSE_KEY=your_license_key

# DataDog for infrastructure
DD_API_KEY=your_datadog_key
```

### Log Management

```bash
# Heroku logs
heroku logs --tail -a your-app

# Vercel logs  
vercel logs

# Docker logs
docker logs -f qstomize-app
```

## 🆘 Troubleshooting

### Common Deployment Issues

**Build Failures:**
```bash
# Clear cache and rebuild
npm run clean
rm -rf node_modules package-lock.json
npm install
npm run build
```

**Database Connection:**
```bash
# Test database connection
npx prisma db push --preview-feature
```

**Environment Variables:**
```bash
# Debug environment
node -e "console.log(process.env)" | grep -i shopify
```

**SSL Issues:**
```bash
# Force HTTPS redirect
app.use((req, res, next) => {
  if (req.header('x-forwarded-proto') !== 'https') {
    res.redirect(`https://${req.header('host')}${req.url}`);
  } else {
    next();
  }
});
```

### Performance Optimization

```bash
# Enable compression
app.use(compression());

# Add caching headers
app.use('/assets', express.static('public/assets', {
  maxAge: '1y'
}));

# Database query optimization
npx prisma generate --optimize
```

## 🔄 CI/CD Pipeline

### GitHub Actions

Create `.github/workflows/deploy.yml`:

```yaml
name: Deploy to Production

on:
  push:
    branches: [main]

jobs:
  deploy:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v2
      - uses: actions/setup-node@v2
        with:
          node-version: '18'
      
      - name: Install dependencies
        run: npm ci
      
      - name: Run tests
        run: npm test
        
      - name: Deploy to Heroku
        uses: akhileshns/heroku-deploy@v3.12.12
        with:
          heroku_api_key: ${{secrets.HEROKU_API_KEY}}
          heroku_app_name: "your-qstomize-app"
          heroku_email: "your-email@example.com"
```

## 📈 Scaling Considerations

### Horizontal Scaling

```bash
# Heroku
heroku ps:scale web=2 -a your-app

# Docker
docker-compose up --scale app=3
```

### Database Scaling

```bash
# Connection pooling
DATABASE_URL="postgresql://user:pass@host:5432/db?connection_limit=20"

# Read replicas
READ_DATABASE_URL="postgresql://user:pass@read-host:5432/db"
```

### CDN Setup

Configure CDN for static assets:

```javascript
// Serve assets from CDN
app.use('/assets', express.static('public/assets', {
  maxAge: '1y',
  setHeaders: (res, path) => {
    res.setHeader('Cache-Control', 'public, max-age=31557600');
  }
}));
```

---

This deployment guide covers all major platforms and deployment scenarios. Choose the method that best fits your infrastructure and requirements.