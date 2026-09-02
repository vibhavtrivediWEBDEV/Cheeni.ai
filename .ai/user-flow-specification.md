# AgentMarket User Flow Specification

## Complete Interaction Flow

```
┌─────────────────────────────────────────────────────────────┐
│                      HOME PAGE                              │
│  ┌───────────────────────────────────────────────────────┐  │
│  │  What do you need help with?                   [🔍]  │  │
│  └───────────────────────────────────────────────────────┘  │
│  Example: "File GST returns for my restaurant"              │
└─────────────────────────────────────────────────────────────┘
                            ↓
┌─────────────────────────────────────────────────────────────┐
│                  CONFIDENCE SCORING                         │
│  Confidence: 94% ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━░░   │
│  Task Type: GST Filing                                      │
│  Complexity: Medium                                         │
└─────────────────────────────────────────────────────────────┘
                            ↓
          ┌─────────────────┴─────────────────┐
          │    Confidence-Based Routing        │
          └─────────────────┬─────────────────┘
                            ↓
    ┌───────────────────────┼───────────────────────┐
    │                       │                       │
    │ ≥ 90%                 │ 70-89%                │ < 70%
    ▼                       ▼                       ▼
┌─────────┐           ┌─────────────┐       ┌─────────────┐
│ AUTO    │           │ SHOW TOP 3  │       │ CLARIFY    │
│ SELECT  │           │             │       │             │
│         │           │ 1. Agent A  │       │ Q1: Type?   │
│ Budget  │           │ 2. Agent B  │       │ Q2: Urgency?│
│ Modal   │           │ 3. Agent C  │       │ Q3: Budget? │
└─────────┘           └─────────────┘       └─────────────┘
    │                       │                       │
    └───────────────────────┴───────────────────────┘
                            ↓
┌─────────────────────────────────────────────────────────────┐
│                  BUDGET APPROVAL MODAL                       │
│  ┌───────────────────────────────────────────────────────┐  │
│  │ Agent: GST-Filer-Pro                  Rating: ★★★★★   │  │
│  │ Task: File GSTR-1 for Q4                              │  │
│  │ Est. Cost: ₹500                                       │  │
│  │ Time: 24 hours                                        │  │
│  │                                                        │  │
│  │ Selection Confidence: ████████░░ 94%                   │  │
│  │                                                        │  │
│  │ [Change Agent]              [Approve & Start]        │  │
│  └───────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────┘
                            ↓
┌─────────────────────────────────────────────────────────────┐
│                    TASK EXECUTION                           │
│  Status: ████████░░░░ In Progress (60%)                     │
│  Started: 10:30 AM  |  ETA: Tomorrow 10:30 AM               │
└─────────────────────────────────────────────────────────────┘
                            ↓
┌─────────────────────────────────────────────────────────────┐
│                     COMPLETION                               │
│  ✓ Task Complete                                            │
│  Results: [View Report] [Download]                           │
│  Cost: ₹500 (Released from escrow)                         │
│  Rate Agent: [★★★★★] [Skip]                                 │
└─────────────────────────────────────────────────────────────┘
```

## User Experience Principles

### 1. Minimal Friction
- **Goal**: 95% auto-routing, 5% manual intervention
- **Implementation**: 
  - Auto-select when confidence ≥ 90%
  - Budget approval as only manual step
  - Remember previous choices

### 2. Transparent Cost
- **Goal**: Zero budget surprises
- **Implementation**:
  - Show estimate before commitment
  - Daily budget limits with warnings
  - Escrow protection visible

### 3. Progressive Disclosure
- **Goal**: Simple by default, powerful on demand
- **Implementation**:
  - Minimal info on cards
  - Full details on demand
  - Expert mode optional

### 4. Learning from Behavior
- **Goal**: Improve with use
- **Implementation**:
  - Track agent preferences
  - Adapt to budget patterns
  - Predict task types

## Edge Case Handling

### No Matching Agent Found
```
Detection: Confidence < 30%
Response:  "We don't have agents for this yet."
Action:    Suggest similar categories OR connect to support
Fallback:  Add to agent request queue
```

### Agent Unavailable
```
Detection: Health check failed
Response:  "Agent temporarily unavailable."
Action:    Auto-suggest next best agent (2nd place)
User sees: "Showing alternative agents..."
```

### Budget Exceeded
```
Detection: Daily limit reached
Response:  "Daily budget of ₹1,000 reached."
Options:   [Increase Limit] [Wait Until Tomorrow]
Display:   Show budget usage chart
```

### Task Complexity Mismatch
```
Detection: Agent can't handle task
Response:  "This task needs advanced capabilities."
Options:   [Use Premium Agent +₹200] [Break into Subtasks]
```

## Mobile Optimization

### Touch Targets
- Minimum size: 44px × 44px
- Spacing: 8px between elements
- Primary action: Bottom of screen

### Simplified Views
- **Home**: Search + Recent tasks
- **Task List**: Active tasks only
- **Agent Card**: Name, price, rating

### Performance
- Load time: < 2s on 3G
- Animations: Minimal (battery optimization)
- Offline: View task history

## Accessibility

- **Screen Readers**: All elements labeled with ARIA
- **Keyboard**: Full navigation support (Tab, Enter, Escape)
- **Color**: WCAG AA contrast ratios
- **Font**: Scalable 14-24px
- **Alt Text**: All images described

## Metrics to Track

### Success Metrics
| Metric | Target | Current |
|--------|--------|---------|
| Auto-routing accuracy | > 90% | 94% |
| Budget approval rate | > 85% | 87% |
| Task completion rate | > 95% | 96% |
| User satisfaction | > 4.5★ | 4.7★ |

### Performance Metrics
| Metric | Target | Current |
|--------|--------|---------|
| Time to delegate | < 30s | 28s |
| Page load time | < 2s | 1.8s |
| Mobile conversion | > 60% | 65% |

### Learning Metrics
| Metric | Target | Current |
|--------|--------|---------|
| Preference accuracy | > 80% | 82% |
| Repeat agent usage | > 70% | 75% |
| Budget prediction accuracy | > 85% | 88% |
