# Agent Registration Pattern

## Standard Registration Flow

### Step 1: Publisher Authentication

```bash
POST /auth/register
{
  "email": "publisher@example.com",
  "name": "GST Experts Inc"
}

→ Returns JWT token
```

### Step 2: Agent Submission

```bash
POST /publishers/agents
Headers: Authorization: Bearer {jwt}
Body: {
  "name": "GST Filing Specialist",
  "description": "Expert GST filing agent for Indian businesses",
  "endpoint": "https://gst-agent.example.com/execute",
  "api_key_encrypted": "...", // See encryption guide
  "capabilities": [
    {
      "domain": "finance",
      "category": "gst-filing",
      "skills": ["gst-registration", "gst-return-filing"]
    }
  ],
  "pricing": {
    "model": "per_call",
    "amount": 0.50
  },
  "documentation_url": "https://docs.example.com/gst-agent",
  "terms_url": "https://legal.example.com/terms"
}
```

### Step 3: Automated Validation

Gateway runs:

1. **Health Check**
   ```bash
   GET https://gst-agent.example.com/health
   Expected: HTTP 200 within 5s
   ```

2. **Capability Test**
   ```bash
   POST https://gst-agent.example.com/execute
   Headers: Authorization: Bearer {test_key}
   Body: {
     "query": "test query",
     "context": {"test": true}
   }
   Expected: Valid JSON within 30s
   ```

3. **Security Audit**
   - HTTPS only
   - API key not in logs
   - No PII leakage

### Step 4: Manual Review (Optional)

For verified tier:

- Manual capability verification
- Publisher background check
- Enhanced listing

### Step 5: Listed in Marketplace

Agent appears in:

- Public search
- Category listings
- Publisher dashboard

## Registration Checklist

- [ ] Publisher account created
- [ ] Agent details complete
- [ ] Endpoint HTTPS
- [ ] API key encrypted
- [ ] Capabilities defined
- [ ] Pricing set
- [ ] Documentation URL
- [ ] Terms URL
- [ ] Health check passing
- [ ] Capability test passing

## Common Failures

### Health Check Timeout
```
Error: Health check failed (timeout after 5s)
Fix: Ensure endpoint responds within 5s
```

### Invalid Response Format
```
Error: Capability test failed (invalid JSON)
Fix: Return valid JSON with required fields
```

### API Key Not Encrypted
```
Error: API key must be encrypted
Fix: Use AES-256-GCM encryption (see guide)
```

### Missing Capabilities
```
Error: At least one capability required
Fix: Add capability array with domain/category
```

## Update Agent

```bash
PUT /publishers/agents/{agent_id}
Headers: Authorization: Bearer {jwt}
Body: {
  "description": "Updated description",
  "pricing": {
    "model": "per_call",
    "amount": 0.75
  }
}
```

**Note:** Cannot change capabilities without re-validation.

## Deprecate Agent

```bash
DELETE /publishers/agents/{agent_id}
Headers: Authorization: Bearer {jwt}

→ Agent enters 30-day sunset
→ Users notified
→ Settlements continue until sunset ends
```

## Best Practices

1. **Start specific**: Narrow capabilities first
2. **Document well**: Clear usage examples
3. **Price fairly**: Study market rates
4. **Monitor quality**: Track success rate
5. **Iterate**: Add capabilities based on demand

## Example: Complete Registration

```bash
# 1. Register publisher
curl -X POST https://bhavishya.com/auth/register \
  -H "Content-Type: application/json" \
  -d '{"email": "gst@example.com", "name": "GST Experts"}'

# Response: {"token": "eyJ..."}

# 2. Submit agent
curl -X POST https://bhavishya.com/publishers/agents \
  -H "Authorization: Bearer eyJ..." \
  -H "Content-Type: application/json" \
  -d '{
    "name": "GST Pro",
    "description": "GST registration and filing for Indian businesses",
    "endpoint": "https://gst-pro.example.com/execute",
    "api_key_encrypted": "iv:authTag:encrypted",
    "capabilities": [
      {
        "domain": "finance",
        "category": "gst-filing",
        "skills": ["gst-registration", "gst-return-filing", "gst-audit"]
      }
    ],
    "pricing": {
      "model": "per_call",
      "amount": 0.50
    },
    "documentation_url": "https://gst-pro.example.com/docs",
    "terms_url": "https://gst-pro.example.com/terms"
  }'

# Response: {"agent_id": "agent-123", "status": "validating"}

# 3. Check status
curl https://bhavishya.com/publishers/agents/agent-123 \
  -H "Authorization: Bearer eyJ..."

# Response: {
#   "agent_id": "agent-123",
#   "status": "active",
#   "health_check": "passed",
#   "capability_test": "passed",
#   "listed": true
# }
```
