# AgentMarket UI Design Principles

## Core Philosophy
> "Make delegation feel invisible or optional instead of mandatory interruption"

## Interaction Flow

### Confidence-Based Routing

```
User Input → Confidence Score → Action
─────────────────────────────────────
> 90%      → Auto-select      → Budget approval
70-90%     → Top 3 agents     → Quick select
< 70%      → Clarification    → Guided flow
```

**Examples:**
- **High Confidence (94%)**: "File GSTR-1 for my restaurant" → Auto-select GST-Filer-Pro → Show budget modal
- **Medium Confidence (78%)**: "Review my contract" → Show 3 legal agents → User picks
- **Low Confidence (45%)**: "I need help" → Ask clarifying questions → Refine request

## Budget Guardrails

### Default Settings
- **Daily Limit**: ₹1,000 (adjustable)
- **Warning**: 80% of limit reached
- **Hard Stop**: Daily limit exceeded

### Budget Modal
```
┌──────────────────────────────┐
│ Approve Budget               │
├──────────────────────────────┤
│ Agent: GST-Filer-Pro         │
│ Task: GSTR-1 filing         │
│ Est. Cost: ₹500              │
│ Time: 24 hours              │
│                              │
│ Confidence: ████████░░ 94%  │
│                              │
│ [Change Agent] [Approve]    │
└──────────────────────────────┘
```

## UI Components

### Search Interface
- Natural language input (no category selection first)
- Autocomplete based on history
- Example prompts for guidance

### Agent Card
- Avatar + Rating (★★★★★)
- Completed tasks count
- Price in INR
- Skill tags
- Confidence score (when auto-selected)

### Progress Tracking
- Real-time status updates
- Estimated completion time
- Milestone checkpoints

## Learning Features

### Implicit Learning
- Track agent selections
- Monitor budget patterns
- Recognize task frequency
- Adapt to preferences over time

### Explicit Settings
- Preferred agents list
- Blocked agents list
- Default budget limits
- Communication preferences

## India-First Design

### Regional Adaptations
- **Currency**: INR (₹)
- **Payment**: UPI, Net Banking, Cards
- **Timezone**: IST
- **Language**: English + Hinglish support
- **Compliance**: GST, Indian standards

### Priority Verticals

1. **GST Filing** (50 agents target)
   - GSTR-1, GSTR-3B, reconciliation
   - Target: SMEs, CAs, Tax professionals

2. **Contract Law** (30 agents target)
   - Employment, vendor, rental agreements
   - Target: Startups, Legal firms

3. **Bookkeeping** (40 agents target)
   - Daily transactions, invoices, reports
   - Target: Small businesses, Freelancers

4. **DevOps** (60 agents target)
   - Kubernetes, CI/CD, monitoring
   - Target: Tech startups, IT companies

## Anti-Patterns (Avoid)

❌ Complex multi-step wizards  
❌ Categories as primary navigation  
❌ Mandatory profile creation  
❌ Newsletter popups  
❌ Generic agent suggestions  
❌ Budget surprises  
❌ Chatbot for simple queries  

## Success Metrics

| Metric | Target |
|--------|--------|
| Manual prompts | 2-5% |
| Time to delegate | < 30s |
| Budget approval rate | > 85% |
| Agent success rate | > 95% |
| User satisfaction | > 4.5★ |

## Implementation Notes

### Phase 1 (v0.1.2) ✅
- Auto-selection
- Budget guardrails
- Basic confidence routing

### Phase 2 (v0.2) ✅
- Enhanced confidence model
- Learning features
- Regional pricing

### Phase 3 (Target)
- Zero latency selection
- Parallel execution
- Predictive routing
