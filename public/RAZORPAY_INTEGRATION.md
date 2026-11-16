# Razorpay Payment Integration - SmartyAI

## Overview

SmartyAI offers a free trial followed by one-time duration plans. There are no recurring charges or automatic renewals.

## Plans

| Plan | Price | Access | Daily token-credit allowance |
|------|-------|--------|-----------------------------|
| Free Trial | Free | 20 AI answer requests | Not applicable |
| Weekly | ₹199 | 7 days | 200 credits/day |
| Monthly | ₹699 | 30 days | 500 credits/day |
| 3 Months | ₹1,499 | 90 days | 10,000 credits/day |

AI answers are billed from actual provider prompt and response tokens at the configured tokens-per-credit rate. The default is 100 provider tokens per credit. A free-trial answer uses one of the 20 requests and does not deduct token credits. Capture actions retain their separately listed fixed costs.

## Architecture

```
User selects a paid duration plan
      ↓
Frontend → POST /api/payment/create-order { planKey: "weekly", amount: 199 }
      ↓
Backend → Razorpay.orders.create()
      ↓
Backend saves Payment record (status: "created")
      ↓
Frontend opens Razorpay Checkout with order_id
      ↓
User pays via Razorpay (UPI/Card/NetBanking/Wallet)
      ↓
Frontend → POST /api/payment/verify { payment details }
      ↓
Backend verifies signature + payment status
      ↓
Backend activates the purchased plan and access expiry
      ↓
Payment record updated (status: "paid")
      ↓
User redirected to home with success message
```

## Database Schema Changes

### User Model
- `planKey` and `planExpiresAt` identify paid duration access.
- `trialRequestsUsed` tracks the 20-request free-trial allowance.
- `creditsUsed` and `creditDay` track daily provider-token usage on paid plans.

### Payment Model (New Collection)
```javascript
{
  userId: ObjectId,
  razorpayOrderId: String,
  razorpayPaymentId: String,
  razorpaySignature: String,
  amount: Number,
  currency: String,
      planKey: 'weekly' | 'monthly' | 'quarterly',
  status: 'created' | 'paid' | 'failed' | 'refunded',
  createdAt: Date,
  paidAt: Date
}
```

## Setup Instructions

### 1. Add Environment Variables

Edit `/Users/benosupport/Downloads/invisible-overlay/server/.env`:

```bash
# Razorpay Production Keys
RAZORPAY_KEY_ID=rzp_live_xxxxx
RAZORPAY_KEY_SECRET=xxxxx

# Optional: For webhook verification (set in Razorpay Dashboard)
RAZORPAY_WEBHOOK_SECRET=xxxxx
```

### 2. Restart Backend

```bash
cd server
npm install  # Already done
node index.js
```


### 3. Access Payment Page

Open: `http://localhost:3000/pricing` or `http://localhost:3000/dashboard/plan`

Or integrate into your app:
```html
<a href="/pricing">View plans</a>
```

## API Endpoints

### 1. Create Order
```http
POST /api/payment/create-order
Authorization: Bearer <token>
Content-Type: application/json

{
      "planKey": "weekly",
      "amount": 199
}

Response 200:
{
  "success": true,
  "orderId": "order_abc123",
      "amount": 199,
  "currency": "INR",
      "planKey": "weekly",
      "planName": "Weekly",
  "keyId": "rzp_live_xxxxx"
}
```

### 2. Verify Payment
```http
POST /api/payment/verify
Authorization: Bearer <token>
Content-Type: application/json

{
  "razorpay_order_id": "order_abc123",
  "razorpay_payment_id": "pay_xyz789",
      "razorpay_signature": "abc123..."
}

Response 200:
{
  "success": true,
  "message": "Payment verified successfully",
      "planKey": "weekly",
      "planName": "Weekly",
      "expiresAt": "2026-11-23T00:00:00.000Z"
}
```

### 3. Payment History
```http
GET /api/payment/history
Authorization: Bearer <token>

Response 200:
{
  "success": true,
  "payments": [
    {
      "_id": "...",
      "amount": 199,
      "planKey": "weekly",
      "status": "paid",
      "createdAt": "2026-09-07T...",
      "paidAt": "2026-09-07T..."
    }
  ]
}
```

### 4. Webhook (Optional)
```http
POST /api/payment/webhook
Content-Type: application/json
X-Razorpay-Signature: <signature>

Handles: payment.captured, payment.failed
```

## Security Features

✅ **Server-side order creation** (amount validated against the plan catalog)  
✅ **Signature verification** (HMAC SHA256)  
✅ **One-time plan activation** after verified payment  
✅ **Webhook signature verification** (optional but recommended)  
✅ **Auth token required** for all endpoints  
✅ **Key Secret never exposed** to frontend  

## Testing

### Test Mode (Recommended First)

1. Use Razorpay Test Mode keys from Dashboard:
   ```
   RAZORPAY_KEY_ID=rzp_test_xxxxx
   RAZORPAY_KEY_SECRET=xxxxx
   ```

2. Test card numbers:
   - **Success**: 4111 1111 1111 1111
   - **Failure**: 4000 0000 0000 0002

3. Any future expiry date + any CVV

### Production Checklist

- [ ] switch to `rzp_live_` keys in `.env`
- [ ] Update webhook URL in Razorpay Dashboard: `https://yourdomain.com/api/payment/webhook`
- [ ] Set webhook secret: `RAZORPAY_WEBHOOK_SECRET=xxxxx`
- [ ] Test payment flow end-to-end
- [ ] Monitor mongodb `payments` collection
- [ ] Check webhook logs in Razorpay Dashboard

## Razorpay Dashboard Setup

1. Go to: https://dashboard.razorpay.com/
2. Settings → API Keys → Generate Key
3. Copy Key ID and Key Secret
4. (Optional) Settings → Webhooks → Add webhook:
   - URL: `https://yourdomain.com/api/payment/webhook`
   - Events: `payment.captured`, `payment.failed`

## Monitoring

### Backend Logs
```
✅ Order created: order_abc123 for user test@example.com, plan: weekly
✅ Payment verified: pay_xyz789 for user test@example.com, plan: weekly
```

### MongoDB Queries
```javascript
// Check payments today
db.payments.find({ 
  status: 'paid', 
  paidAt: { $gte: new Date(Date.now() - 24*60*60*1000) }
})

// Active plans
db.users.find({ planExpiresAt: { $gt: new Date() } }).sort({ planExpiresAt: 1 }).limit(10)

// Payment failures
db.payments.find({ status: 'failed' })
```

## Troubleshooting

| Issue | Solution |
|-------|----------|
| "Payment gateway not configured" | Check `.env` has `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` |
| "Invalid signature" | Key Secret mismatch between `.env` and Razorpay Dashboard |
| Payment stuck in "created" | Check webhook logs or manually verify via `/api/payment/verify` |
| CORS errors | Ensure backend CORS allows your frontend origin |
| Auth failed | Check `Authorization: Bearer <token>` header |

## Files Modified

1. ✅ `server/index.js` - Added Razorpay integration, Payment model, APIs
2. ✅ `server/.env.example` - Added Razorpay config template
3. ✅ `public/buy-credits.html` - Payment page frontend
4. ✅ `public/RAZORPAY_INTEGRATION.md` - This documentation

## Next Steps

1. Add `.env` with your Razorpay keys
2. Restart backend: `cd server && node index.js`
3. Test payment flow in Test Mode first
4. Go live with production keys
5. Set up webhook for production reliability

## Support

- Razorpay Docs: https://razorpay.com/docs/
- Node SDK: https://github.com/razorpay/razorpay-node
- Dashboard: https://dashboard.razorpay.com/
