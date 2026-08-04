# Screen Snip OCR - Deploy Script (PowerShell)
# Prerequisites: AWS SAM CLI, AWS CLI configured with credentials

param(
    [switch]$Guided,
    [string]$Region = "us-east-1"
)

Write-Host "=== Screen Snip OCR - Deploy ===" -ForegroundColor Cyan

# Step 1: Build
Write-Host "`n[1/3] Building SAM application..." -ForegroundColor Yellow
sam build
if ($LASTEXITCODE -ne 0) {
    Write-Host "Build failed!" -ForegroundColor Red
    exit 1
}

# Step 2: Deploy
Write-Host "`n[2/3] Deploying to AWS..." -ForegroundColor Yellow
if ($Guided) {
    sam deploy --guided
} else {
    sam deploy --region $Region
}
if ($LASTEXITCODE -ne 0) {
    Write-Host "Deploy failed!" -ForegroundColor Red
    exit 1
}

# Step 3: Get API URL
Write-Host "`n[3/3] Retrieving API endpoint..." -ForegroundColor Yellow
$stackOutput = aws cloudformation describe-stacks `
    --stack-name screen-snip-ocr `
    --region $Region `
    --query "Stacks[0].Outputs[?OutputKey=='ApiEndpoint'].OutputValue" `
    --output text

if ($stackOutput) {
    Write-Host "`nDeploy complete!" -ForegroundColor Green
    Write-Host "API Endpoint: $stackOutput" -ForegroundColor Cyan
    Write-Host "`nNext step: Update API_URL in frontend/app.js with this URL." -ForegroundColor Yellow

    # Auto-update frontend if requested
    $content = Get-Content "frontend/app.js" -Raw
    $updated = $content -replace 'const API_URL = "";', "const API_URL = `"$stackOutput`";"
    Set-Content "frontend/app.js" -Value $updated
    Write-Host "frontend/app.js updated automatically." -ForegroundColor Green
} else {
    Write-Host "Could not retrieve API URL. Check the stack outputs manually." -ForegroundColor Red
}
