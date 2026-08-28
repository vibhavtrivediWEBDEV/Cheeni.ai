/**
 * Test UI rendering with simulated GLM responses
 */

// Simulate GLM responses with various formats
const testResponses = [
  {
    name: 'HTML strong tags',
    response: `<strong>Definition:</strong> useState is a React Hook that lets functional components store and update state.

<strong>Key points:</strong>

<ul>
<li>Returns an array with current state and setter function</li>
<li>Initial value is used on first render</li>
<li>Setter triggers a re-render</li>
</ul>`
  },
  {
    name: 'Markdown formatting',
    response: `**Definition**

useState is a React Hook that lets functional components store and update state.

**Syntax**

\`\`\`javascript
const [state, setState] = useState(initialValue);
\`\`\`

**Example**

\`\`\`javascript
const [count, setCount] = useState(0);
\`\`\`

**Key points**

- Returns an array with current state and setter function
- Initial value is used on first render
- Setter triggers a re-render`
  },
  {
    name: 'Mixed HTML and Markdown',
    response: `<strong>Definition</strong>

useState is a React Hook.

**Key points**

- Works in functional components
- Can store <code>any</code> value
- Use \`useState\` for simple state`
  }
];

console.log('\n🧪 Testing Response Parser Rendering...\n');
console.log('='.repeat(80));

// Test with the response parser
const { ResponseParser } = window || {};

testResponses.forEach(test => {
  console.log(`\n${test.name}`);
  console.log('-'.repeat(80));
  console.log('INPUT:');
  console.log(test.response);
  console.log('\nEXPECTED: Clean rendered output without HTML entity codes');
  console.log('='.repeat(80));
});
