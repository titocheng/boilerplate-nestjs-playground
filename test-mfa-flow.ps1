# MFA Test Script for PowerShell
# Run: .\test-mfa-flow.ps1

$baseUrl = "http://localhost:3000/api"
$email = "mfa-test-$(Get-Random)@example.com"
$password = "Password123!"

Write-Host "=== MFA Test Flow ===" -ForegroundColor Cyan
Write-Host ""

# Step 1: Register
Write-Host "1. Registering user: $email" -ForegroundColor Yellow
try {
    $register = Invoke-RestMethod -Uri "$baseUrl/auth/register" -Method POST -ContentType "application/json" -Body (@{
        email = $email
        password = $password
        firstName = "MFA"
        lastName = "Tester"
    } | ConvertTo-Json)
    Write-Host "   Registration successful!" -ForegroundColor Green
} catch {
    Write-Host "   Registration failed: $($_.Exception.Message)" -ForegroundColor Red
    exit
}   

# Step 2: Login
Write-Host ""
Write-Host "2. Logging in..." -ForegroundColor Yellow
$login = Invoke-RestMethod -Uri "$baseUrl/auth/login" -Method POST -ContentType "application/json" -Body (@{
    email = $email
    password = $password
} | ConvertTo-Json)
$token = $login.accessToken
Write-Host "   Login successful! Got access token." -ForegroundColor Green

# Step 3: Setup TOTP
Write-Host ""
Write-Host "3. Setting up TOTP..." -ForegroundColor Yellow
$setup = Invoke-RestMethod -Uri "$baseUrl/mfa/totp/setup" -Method POST -Headers @{Authorization="Bearer $token"}
Write-Host "   TOTP Secret: $($setup.secret)" -ForegroundColor Cyan
Write-Host "   Manual Entry: $($setup.manualEntryKey)" -ForegroundColor Cyan
Write-Host ""
Write-Host "   Instructions:" -ForegroundColor Yellow
Write-Host "   - Open Google Authenticator / Microsoft Authenticator / Authy"
Write-Host "   - Add new account > Enter setup key"
Write-Host "   - Paste the secret above"
Write-Host ""

# Step 4: Wait for user to add to authenticator
Write-Host "4. Enter the 6-digit code from your authenticator app:" -ForegroundColor Yellow
$code = Read-Host "   Code"

# Step 5: Verify TOTP
Write-Host ""
Write-Host "5. Verifying TOTP setup..." -ForegroundColor Yellow
try {
    $verify = Invoke-RestMethod -Uri "$baseUrl/mfa/totp/verify" -Method POST -Headers @{Authorization="Bearer $token"} -ContentType "application/json" -Body (@{
        code = $code
    } | ConvertTo-Json)
    Write-Host "   MFA enabled successfully!" -ForegroundColor Green
    Write-Host ""
    Write-Host "   BACKUP CODES (save these!):" -ForegroundColor Red
    $verify.backupCodes | ForEach-Object { Write-Host "   - $_" -ForegroundColor Cyan }
} catch {
    Write-Host "   Verification failed: $($_.Exception.Message)" -ForegroundColor Red
    exit
}

# Step 6: Test MFA login
Write-Host ""
Write-Host "6. Testing MFA login flow..." -ForegroundColor Yellow
$mfaLogin = Invoke-RestMethod -Uri "$baseUrl/auth/login" -Method POST -ContentType "application/json" -Body (@{
    email = $email
    password = $password
} | ConvertTo-Json)

if ($mfaLogin.mfaRequired) {
    Write-Host "   MFA required! Available methods: $($mfaLogin.mfaMethods -join ', ')" -ForegroundColor Green
    Write-Host ""
    Write-Host "7. Enter the NEW 6-digit code from your authenticator:" -ForegroundColor Yellow
    $newCode = Read-Host "   Code"
    
    $complete = Invoke-RestMethod -Uri "$baseUrl/mfa/verify" -Method POST -ContentType "application/json" -Body (@{
        mfaToken = $mfaLogin.mfaToken
        code = $newCode
        method = "TOTP"
    } | ConvertTo-Json)
    
    Write-Host ""
    Write-Host "   MFA verification successful!" -ForegroundColor Green
    Write-Host "   New access token received." -ForegroundColor Green
} else {
    Write-Host "   ERROR: MFA should be required but wasn't!" -ForegroundColor Red
}

Write-Host ""
Write-Host "=== Test Complete ===" -ForegroundColor Cyan
Write-Host "User email: $email"
Write-Host "Password: $password"

