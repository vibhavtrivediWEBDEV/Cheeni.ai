# Health Check Pattern

## Overview

All agents must implement `/health` endpoint for monitoring.

## Endpoint Specification

```bash
GET /health
```

### Requirements

- **Method**: GET
- **Timeout**: 5 seconds
- **Response**: JSON
- **Status Code**: 200 (healthy), 500 (unhealthy)

---

## Response Format

### Healthy Response

```json
{
  "status": "healthy",
  "version": "1.0.0",
  "uptime_seconds": 86400,
  "checks": {
    "database": "ok",
    "api": "ok",
    "memory": "ok"
  }
}
```

### Unhealthy Response

```json
{
  "status": "unhealthy",
  "version": "1.0.0",
  "uptime_seconds": 60,
  "error": "Database connection failed",
  "checks": {
    "database": "failed",
    "api": "ok",
    "memory": "ok"
  }
}
```

---

## Implementation Examples

### Node.js (Express)

```typescript
import express from 'express';

const app = express();

app.get('/health', async (req, res) => {
  try {
    const checks = {
      database: await checkDatabase(),
      api: await checkExternalAPI(),
      memory: process.memoryUsage().heapUsed < 500 * 1024 * 1024
    };
    
    const healthy = Object.values(checks).every(v => v === true);
    
    res.status(healthy ? 200 : 500).json({
      status: healthy ? 'healthy' : 'unhealthy',
      version: process.env.npm_package_version,
      uptime_seconds: process.uptime(),
      checks
    });
  } catch (error) {
    res.status(500).json({
      status: 'unhealthy',
      error: error.message
    });
  }
});

async function checkDatabase() {
  // Test database connection
  return true;
}

async function checkExternalAPI() {
  // Test external API
  return true;
}
```

---

### Python (FastAPI)

```python
from fastapi import FastAPI
import time

app = FastAPI()

start_time = time.time()

@app.get("/health")
async def health():
    checks = {
        "database": await check_database(),
        "api": await check_external_api(),
        "memory": True  # Add actual memory check
    }
    
    healthy = all(checks.values())
    
    return {
        "status": "healthy" if healthy else "unhealthy",
        "version": "1.0.0",
        "uptime_seconds": time.time() - start_time,
        "checks": checks
    }
```

---

## Gateway Health Check Logic

### Timing

```typescript
async function checkAgentHealth(agent: Agent): Promise<boolean> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  
  try {
    const start = Date.now();
    const response = await fetch(`${agent.endpoint}/health`, {
      signal: controller.signal
    });
    const duration = Date.now() - start;
    
    clearTimeout(timeout);
    
    if (response.ok) {
      const data = await response.json();
      logger.info('Health check passed', {
        agent_id: agent.id,
        duration_ms: duration,
        status: data.status
      });
      return true;
    } else {
      logger.warn('Health check failed', {
        agent_id: agent.id,
        status: response.status
      });
      return false;
    }
  } catch (error) {
    clearTimeout(timeout);
    logger.error('Health check error', {
      agent_id: agent.id,
      error: error.message
    });
    return false;
  }
}
```

---

## Failure Handling

### Automatic Retry

```
Try 1: Fail (timeout)
Wait 1s
Try 2: Fail (500 error)
Wait 2s
Try 3: Fail (timeout)
→ Mark agent as unhealthy
```

### Status Transitions

```
healthy → unhealthy (3 consecutive failures)
unhealthy → healthy (1 success)
```

---

## Monitoring

### Prometheus Metrics

```typescript
health_check_duration_ms{agent_id="agent-123"} 150
health_check_status{agent_id="agent-123"} 1  // 1=healthy, 0=unhealthy
```

### Alerts

```
Alert: Agent unhealthy for > 5 minutes
Action: 
  1. Pause agent (stop routing)
  2. Notify publisher
  3. Investigate root cause
```

---

## Best Practices

1. **Keep it fast**: Respond within 500ms (5s timeout is generous)
2. **Check critical dependencies**: Database, API, memory
3. **Don't log sensitive data**: No API keys, user data
4. **Return meaningful errors**: Help publisher debug
5. **Version your agent**: Include version in response

---

## Common Health Check Mistakes

### Mistake 1: Too Slow
```typescript
// Bad: Takes 10s
await heavyComputation();

// Good: Caches result
if (!this.cachedHealth) {
  this.cachedHealth = await checkHealth();
}
return this.cachedHealth;
```

### Mistake 2: Checks Non-Critical Dependencies
```typescript
// Bad: Fails if optional service down
checks.weather_api: await checkWeatherAPI()

// Good: Only check critical dependencies
checks.database: await checkDatabase()
```

### Mistake 3: No Error Handling
```typescript
// Bad: Crashes on error
const db = await database.connect();
return { status: 'healthy' };

// Good: Handle errors
try {
  await database.connect();
  return { status: 'healthy' };
} catch (error) {
  return { status: 'unhealthy', error: error.message };
}
```
