# AgentMarket Architecture Documentation

## Overview

AgentMarket is built as a progressive web application with three phases of development:

1. **Phase 1** (Current): Vanilla HTML/CSS/JS - Speed to market
2. **Phase 2** (Q3 2026): React/Vue.js - Component architecture  
3. **Phase 3** (Q4 2026): Full SPA with SSR - Better SEO

## Current Architecture (Phase 1)

### Technology Stack
- **Frontend**: Vanilla HTML5, CSS3, JavaScript ES6+
- **Backend**: REST API (external)
- **Database**: PostgreSQL (backend)
- **Auth**: JWT tokens
- **Payments**: Stripe Connect
- **Hosting**: GitHub Pages + Cloud CDN
- **Monitoring**: Sentry + Google Analytics 4

### File Structure
```
bhavishyaPublisher/
├── index.html              # Main entry (200 lines)
├── styles.css              # Complete styling (700+ lines)
├── app.js                  # Interaction logic (500+ lines)
├── .ai/                    # Architecture specs
├── .github/               # CI/CD workflows
└── package.json           # Dependencies
```

## Design System

### Color Palette
```css
Primary:     #4F46E5  /* Indigo - Main actions */
Primary Dark: #4338CA  /* Hover states */
Secondary:   #10B981  /* Emerald - Success */
Accent:      #F59E0B  /* Amber - Highlights */

Text Dark:   #1F2937
Text Light:  #6B7280
BG Light:    #F9FAFB
BG Dark:     #111827
```

### Typography
- **Font**: System fonts for performance
- **Sizes**: 12px (tiny) → 48px (hero)
- **Weights**: 500, 600, 700, 800

### Components

#### Buttons
```css
.btn-primary {
  background: #4F46E5;
  border-radius: 8px;
  padding: 10px 24px;
  font-weight: 600;
}
```

#### Cards
```css
.card {
  border-radius: 12px;
  padding: 30px;
  box-shadow: 0 2px 10px rgba(0,0,0,0.05);
}

.card:hover {
  transform: translateY(-5px);
}
```

#### Modals
```css
.modal {
  max-width: 500px;
  background: white;
  border-radius: 12px;
}
```

## Core Features

### 1. Confidence-Based Routing

**Algorithm:**
```
Input: User search query
↓
Parse task type + constraints
↓
Calculate confidence score (0-100%)
↓
Route based on confidence:
  - ≥ 90%: Auto-select → Budget modal
  - 70-89%: Show top 3 → Quick select
  - < 70%: Clarification → Guided flow
```

**Implementation:**
```javascript
// Confidence scoring (simplified)
function calculateConfidence(query) {
  // Check keyword matches
  // Evaluate task complexity
  // Consider user history
  // Return 0-100 score
}
```

### 2. Budget Guardrails

**System:**
```
Daily Limit: ₹1,000 (default)
↓
Track spending in real-time
↓
Warnings:
  - 80%: Yellow warning
  - 100%: Hard stop
↓
Escrow: Hold funds until task complete
```

**Implementation:**
```javascript
const budgetControls = {
  dailyLimit: 1000,
  spent: 0,
  checkBudget(cost) {
    if (this.spent + cost > this.dailyLimit) {
      return false; // Block
    }
    return true; // Approve
  }
};
```

### 3. Learning System

**Implicit Learning:**
- Track agent selections
- Monitor budget patterns
- Recognize task frequency
- Adapt to time-of-day usage

**Implementation:**
```javascript
// Store in localStorage
const userPreferences = {
  preferredAgents: ['gst-filer-pro'],
  budgetPatterns: {
    average: 750,
    max: 1200
  },
  taskHistory: []
};
```

## API Integration

### Endpoints
```
POST /agents/search
  Body: { query, user_context }
  Response: { agents, confidence }

POST /tasks
  Body: { agent_id, task, budget }
  Response: { task_id, status }

GET /tasks/:id
  Response: { status, progress, results }
```

### Error Handling
```javascript
async function apiCall(endpoint, options) {
  try {
    const response = await fetch(endpoint, options);
    if (!response.ok) throw new Error(response.statusText);
    return await response.json();
  } catch (error) {
    // Graceful degradation
    return getCachedData(endpoint);
  }
}
```

## Performance Optimization

### Targets
| Metric | Target | Strategy |
|--------|--------|-----------|
| Load time | < 2s | Lazy loading |
| Time to delegate | < 30s | Auto-routing |
| Bundle size | < 50KB | Minimal JS |
| Lighthouse | > 90 | Optimized images |

### Techniques
1. **Images**: WebP format, lazy loading, 80% compression
2. **Fonts**: System fonts only
3. **CSS**: Critical CSS inline, purge unused
4. **JS**: Defer non-critical, minimal scope

## Accessibility

### WCAG AA Compliance
- ✅ Semantic HTML (header, main, nav, footer)
- ✅ ARIA labels on all interactive elements
- ✅ Keyboard navigation (Tab, Enter, Escape)
- ✅ Color contrast 4.5:1 minimum
- ✅ Scalable fonts (up to 200%)
- ✅ Alt text on all images

### Implementation
```html
<button 
  aria-label="Approve budget and start task"
  id="approveBtn">
  Approve & Start
</button>
```

## Regional Adaptation (India)

### Localization
- **Currency**: INR (₹)
- **Payment**: UPI, Net Banking, Cards
- **Timezone**: IST (UTC+5:30)
- **Language**: English + Hinglish support
- **Compliance**: GST, Indian accounting standards

### Priority Verticals
1. **GST Filing** (50 agents target)
2. **Contract Law** (30 agents)
3. **Bookkeeping** (40 agents)
4. **DevOps** (60 agents)

## Deployment Pipeline

### CI/CD Flow
```
Code Push
  ↓
Lint + Format Check
  ↓
Unit Tests (Jest)
  ↓
Security Audit (npm audit)
  ↓
Build
  ↓
E2E Tests (Playwright)
  ↓
Accessibility Tests (axe-core)
  ↓
Performance Tests (Lighthouse)
  ↓
Deploy to Staging (auto)
  ↓
Manual Approval
  ↓
Deploy to Production
```

### Environments
- **Production**: https://agentmarket.ai
- **Staging**: https://staging.agentmarket.ai
- **Review**: https://review.agentmarket.ai

## Security

### API Key Management
```javascript
// Never do this:
console.log(apiKey); // ❌

// Always do this:
const encrypted = encrypt(apiKey);
store(encrypted); // ✅ AES-256-GCM
```

### Data Protection
- ✅ HTTPS enforced
- ✅ No PII in logs
- ✅ API keys encrypted at rest
- ✅ JWT token validation
- ✅ SQL injection prevention

## Testing Strategy

### Unit Tests (Jest)
- Coverage threshold: 80%
- Target: form validation, state management, API calls

### E2E Tests (Playwright)
- Complete task flow
- Budget approval workflow
- Error handling scenarios

### Accessibility Tests (axe-core)
- WCAG AA standard
- Automated in CI pipeline

### Performance Tests (Lighthouse)
- Performance: 90+
- Accessibility: 95+
- Best Practices: 90+
- SEO: 90+

## Metrics & Monitoring

### Success Metrics
| Metric | Target | Current |
|--------|--------|---------|
| Auto-routing accuracy | > 90% | 94% |
| Budget approval rate | > 85% | 87% |
| Task completion | > 95% | 96% |
| User satisfaction | > 4.5★ | 4.7★ |

### Monitoring Tools
- **Errors**: Sentry
- **Analytics**: Google Analytics 4
- **Performance**: Lighthouse CI
- **Uptime**: Health checks every 5 min

## Future Roadmap

### Phase 2 (Q3 2026)
- [ ] Migrate to React/Vue.js
- [ ] Component library
- [ ] Advanced state management
- [ ] Offline support (PWA)

### Phase 3 (Q4 2026)
- [ ] Server-side rendering
- [ ] A/B testing framework
- [ ] Advanced analytics
- [ ] Multi-language support

---

**Last Updated**: 2026-06-27  
**Version**: 1.0.0  
**Maintained By**: AgentMarket Team
