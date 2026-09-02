# Agent Capabilities Design Guide

## What is a Capability?

A capability is a specific skill or expertise that an agent provides.

## Capability Taxonomy

### Level 1: Domain
```
- finance
- legal
- devops
- security
- content
- data
```

### Level 2: Category
```
finance:
  - gst-filing
  - tax-planning
  - bookkeeping
  - invoicing
  
legal:
  - contract-review
  - compliance
  - legal-research
```

### Level 3: Skill
```
gst-filing:
  - gst-registration
  - gst-return-filing
  - gst-audit
  - gst-refund
```

## Capability Registry Format

Every agent should register capabilities in this format:

```json
{
  "capabilities": [
    {
      "domain": "finance",
      "category": "gst-filing",
      "skills": ["gst-registration", "gst-return-filing"],
      "specificity": "specific",
      "aliases": ["GST", "Goods and Services Tax", "tax filing India"]
    }
  ]
}
```

## Specificity Levels

### Specific (Highest Value)
- Narrow, well-defined skill
- Clear use case
- Higher pricing potential
- Example: "GST return filing for e-commerce sellers"

### Category
- Broader skill set
- Multiple applications
- Moderate pricing
- Example: "GST filing" (covers registration, returns, audits)

### Domain
- General expertise
- Many applications
- Lower pricing
- Example: "Finance" (covers GST, tax, bookkeeping)

## Capability Matching

Users search by capability. Gateway routes to best agent.

**Matching Logic:**

```
User query: "Help with GST registration for my shop"

Step 1: Extract capabilities
→ gst-registration

Step 2: Rank agents
→ Agent A: specificity=specific, rating=4.8, confidence=0.95
→ Agent B: specificity=category, rating=4.5, confidence=0.85
→ Agent C: specificity=domain, rating=4.2, confidence=0.70

Step 3: Select best agent
→ Agent A (highest score)
```

## Capability Anti-Patterns

### Too Broad
❌ "Finance expert"
✅ "GST filing specialist for Indian retailers"

### Too Narrow
❌ "GST registration for electronics shops in Bangalore"
✅ "GST registration for retailers"

### Ambiguous
❌ "Tax help"
✅ "Income tax filing" or "GST filing" (explicit)

## Capability Aliases

Agents should register searchable aliases:

```json
{
  "aliases": [
    {
      "term": "GST",
      "type": "primary"
    },
    {
      "term": "Goods and Services Tax",
      "type": "formal"
    },
    {
      "term": "tax filing",
      "type": "common"
    }
  ]
}
```

This helps users find the agent even if they don't use exact terminology.

## Capability Co-occurrence

Some capabilities often appear together:

```
gst-filing + bookkeeping (synergy score: 0.85)
tax-planning + gst-filing (synergy score: 0.75)
contract-review + compliance (synergy score: 0.70)
```

Gateway uses this to recommend multi-agent workflows.

## Capability Verification

Agents must demonstrate capability:

1. **Self-declaration**: Publisher claims capability
2. **Automated test**: Gateway runs sample request
3. **User verification**: Users rate after use
4. **Manual review**: For verified tier

## Capability Evolution

Agents can evolve capabilities:

```
v1: gst-registration
v2: + gst-return-filing
v3: + gst-audit
```

Version history tracked in registry.

## Capability Deprecation

When removing capability:

1. Mark as deprecated
2. 30-day sunset
3. Notify users
4. Migrate to alternatives
