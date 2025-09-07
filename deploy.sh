#!/bin/bash

# ========================================
# QSTOMIZE DESIGN APP - AUTOMATED DEPLOYMENT SCRIPT
# ========================================

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Configuration
APP_NAME="qstomize-design-app"
PLATFORMS=("heroku" "vercel" "docker")

echo -e "${BLUE}🎨 Qstomize Design App - Deployment Script${NC}"
echo "=============================================="
echo ""

# Functions
log_info() {
    echo -e "${BLUE}[INFO]${NC} $1"
}

log_success() {
    echo -e "${GREEN}[SUCCESS]${NC} $1"
}

log_warning() {
    echo -e "${YELLOW}[WARNING]${NC} $1"
}

log_error() {
    echo -e "${RED}[ERROR]${NC} $1"
}

check_command() {
    if ! command -v $1 &> /dev/null; then
        log_error "$1 is required but not installed"
        return 1
    fi
    return 0
}

check_prerequisites() {
    log_info "Checking prerequisites..."
    
    local missing_deps=false
    
    # Check Node.js
    if ! check_command "node"; then
        missing_deps=true
    else
        NODE_VERSION=$(node --version)
        log_success "Node.js $NODE_VERSION installed"
    fi
    
    # Check npm
    if ! check_command "npm"; then
        missing_deps=true
    else
        NPM_VERSION=$(npm --version)
        log_success "npm $NPM_VERSION installed"
    fi
    
    # Check Git
    if ! check_command "git"; then
        missing_deps=true
    else
        GIT_VERSION=$(git --version)
        log_success "$GIT_VERSION installed"
    fi
    
    if [ "$missing_deps" = true ]; then
        log_error "Please install missing dependencies and try again"
        exit 1
    fi
    
    log_success "All prerequisites met"
    echo ""
}

setup_environment() {
    log_info "Setting up environment..."
    
    # Check if .env exists
    if [ ! -f ".env" ]; then
        if [ -f ".env.example" ]; then
            cp .env.example .env
            log_warning ".env file created from .env.example"
            log_warning "Please update .env with your configuration before deploying"
            echo ""
            echo "Required environment variables:"
            echo "- SHOPIFY_API_KEY"
            echo "- SHOPIFY_API_SECRET"
            echo "- DATABASE_URL"
            echo "- CLOUDINARY_CLOUD_NAME"
            echo "- CLOUDINARY_API_KEY"
            echo "- CLOUDINARY_API_SECRET"
            echo ""
            read -p "Have you updated the .env file? (y/N): " -n 1 -r
            echo ""
            if [[ ! $REPLY =~ ^[Yy]$ ]]; then
                log_error "Please update .env file and run the script again"
                exit 1
            fi
        else
            log_error ".env.example file not found"
            exit 1
        fi
    fi
    
    # Install dependencies
    log_info "Installing dependencies..."
    npm ci
    
    log_success "Environment setup complete"
    echo ""
}

validate_environment() {
    log_info "Validating environment variables..."
    
    local missing_vars=()
    
    # Load .env file
    if [ -f ".env" ]; then
        export $(cat .env | grep -v '^#' | xargs)
    fi
    
    # Check required variables
    [ -z "$SHOPIFY_API_KEY" ] && missing_vars+=("SHOPIFY_API_KEY")
    [ -z "$SHOPIFY_API_SECRET" ] && missing_vars+=("SHOPIFY_API_SECRET")
    [ -z "$DATABASE_URL" ] && missing_vars+=("DATABASE_URL")
    [ -z "$CLOUDINARY_CLOUD_NAME" ] && missing_vars+=("CLOUDINARY_CLOUD_NAME")
    [ -z "$CLOUDINARY_API_KEY" ] && missing_vars+=("CLOUDINARY_API_KEY")
    [ -z "$CLOUDINARY_API_SECRET" ] && missing_vars+=("CLOUDINARY_API_SECRET")
    
    if [ ${#missing_vars[@]} -ne 0 ]; then
        log_error "Missing required environment variables:"
        for var in "${missing_vars[@]}"; do
            echo "  - $var"
        done
        exit 1
    fi
    
    log_success "Environment variables validated"
    echo ""
}

run_tests() {
    log_info "Running tests..."
    
    # Check if test script exists
    if npm run | grep -q "test"; then
        npm test
        log_success "All tests passed"
    else
        log_warning "No test script found, skipping tests"
    fi
    echo ""
}

build_application() {
    log_info "Building application..."
    
    # Generate Prisma client
    npx prisma generate
    
    # Build application (if build script exists)
    if npm run | grep -q "build"; then
        npm run build
        log_success "Application built successfully"
    else
        log_warning "No build script found, skipping build"
    fi
    
    echo ""
}

deploy_heroku() {
    log_info "Deploying to Heroku..."
    
    # Check Heroku CLI
    if ! check_command "heroku"; then
        log_error "Heroku CLI not found. Please install it first:"
        echo "https://devcenter.heroku.com/articles/heroku-cli"
        return 1
    fi
    
    # Check if logged in
    if ! heroku auth:whoami &> /dev/null; then
        log_warning "Not logged into Heroku. Please log in:"
        heroku auth:login
    fi
    
    # Get app name
    read -p "Enter Heroku app name (press Enter for '$APP_NAME'): " heroku_app_name
    heroku_app_name=${heroku_app_name:-$APP_NAME}
    
    # Check if app exists
    if ! heroku apps:info "$heroku_app_name" &> /dev/null; then
        log_info "Creating Heroku app: $heroku_app_name"
        heroku create "$heroku_app_name"
        
        # Add PostgreSQL addon
        heroku addons:create heroku-postgresql:mini -a "$heroku_app_name"
        
        # Add Redis addon
        heroku addons:create heroku-redis:mini -a "$heroku_app_name"
    fi
    
    # Set environment variables
    log_info "Setting environment variables..."
    heroku config:set \
        SHOPIFY_API_KEY="$SHOPIFY_API_KEY" \
        SHOPIFY_API_SECRET="$SHOPIFY_API_SECRET" \
        SHOPIFY_APP_URL="https://$heroku_app_name.herokuapp.com" \
        CLOUDINARY_CLOUD_NAME="$CLOUDINARY_CLOUD_NAME" \
        CLOUDINARY_API_KEY="$CLOUDINARY_API_KEY" \
        CLOUDINARY_API_SECRET="$CLOUDINARY_API_SECRET" \
        NODE_ENV="production" \
        -a "$heroku_app_name"
    
    # Deploy
    log_info "Deploying to Heroku..."
    git add .
    git commit -m "Deploy to Heroku: $(date)" || true
    git push heroku main
    
    # Run migrations
    log_info "Running database migrations..."
    heroku run npx prisma migrate deploy -a "$heroku_app_name"
    
    # Scale app
    heroku ps:scale web=1 -a "$heroku_app_name"
    
    log_success "Deployed to Heroku: https://$heroku_app_name.herokuapp.com"
}

deploy_vercel() {
    log_info "Deploying to Vercel..."
    
    # Check Vercel CLI
    if ! check_command "vercel"; then
        log_warning "Vercel CLI not found. Installing..."
        npm install -g vercel
    fi
    
    # Deploy
    log_info "Deploying to Vercel..."
    vercel --prod --confirm \
        -e SHOPIFY_API_KEY="$SHOPIFY_API_KEY" \
        -e SHOPIFY_API_SECRET="$SHOPIFY_API_SECRET" \
        -e DATABASE_URL="$DATABASE_URL" \
        -e CLOUDINARY_CLOUD_NAME="$CLOUDINARY_CLOUD_NAME" \
        -e CLOUDINARY_API_KEY="$CLOUDINARY_API_KEY" \
        -e CLOUDINARY_API_SECRET="$CLOUDINARY_API_SECRET" \
        -e NODE_ENV="production"
    
    log_success "Deployed to Vercel"
}

deploy_docker() {
    log_info "Building Docker image..."
    
    # Check Docker
    if ! check_command "docker"; then
        log_error "Docker not found. Please install Docker first"
        return 1
    fi
    
    # Build image
    docker build -t "$APP_NAME:latest" .
    
    log_info "Docker image built: $APP_NAME:latest"
    
    # Ask for registry
    read -p "Push to Docker registry? (y/N): " -n 1 -r
    echo ""
    if [[ $REPLY =~ ^[Yy]$ ]]; then
        read -p "Enter registry (e.g., yourusername): " registry
        if [ ! -z "$registry" ]; then
            docker tag "$APP_NAME:latest" "$registry/$APP_NAME:latest"
            docker push "$registry/$APP_NAME:latest"
            log_success "Image pushed to registry: $registry/$APP_NAME:latest"
        fi
    fi
}

deploy_shopify_cli() {
    log_info "Deploying with Shopify CLI..."
    
    # Check Shopify CLI
    if ! check_command "shopify"; then
        log_warning "Shopify CLI not found. Installing..."
        npm install -g @shopify/cli @shopify/theme
    fi
    
    # Initialize app if needed
    if [ ! -f "shopify.app.toml" ]; then
        log_info "Initializing Shopify app..."
        shopify app init --name="$APP_NAME"
    fi
    
    # Deploy
    shopify app deploy
    
    log_success "Deployed with Shopify CLI"
}

show_menu() {
    echo ""
    echo "Select deployment platform:"
    echo "1) Heroku"
    echo "2) Vercel"
    echo "3) Docker"
    echo "4) Shopify CLI"
    echo "5) All platforms"
    echo "6) Exit"
    echo ""
}

main() {
    check_prerequisites
    setup_environment
    validate_environment
    run_tests
    build_application
    
    while true; do
        show_menu
        read -p "Enter your choice (1-6): " choice
        
        case $choice in
            1)
                deploy_heroku
                ;;
            2)
                deploy_vercel
                ;;
            3)
                deploy_docker
                ;;
            4)
                deploy_shopify_cli
                ;;
            5)
                log_info "Deploying to all platforms..."
                deploy_heroku
                deploy_vercel
                deploy_docker
                log_success "Deployment to all platforms complete"
                ;;
            6)
                log_info "Exiting..."
                exit 0
                ;;
            *)
                log_error "Invalid option. Please choose 1-6."
                ;;
        esac
        
        echo ""
        read -p "Deploy to another platform? (y/N): " -n 1 -r
        echo ""
        if [[ ! $REPLY =~ ^[Yy]$ ]]; then
            break
        fi
    done
    
    echo ""
    log_success "Deployment script completed!"
    echo ""
    echo "🎉 Your Qstomize Design App is now deployed!"
    echo ""
    echo "Next steps:"
    echo "1. Update your Shopify app settings with the deployed URL"
    echo "2. Configure webhooks in Shopify Partner Dashboard"
    echo "3. Test the app installation on a development store"
    echo "4. Monitor logs and performance"
    echo ""
}

# Run main function
main "$@"