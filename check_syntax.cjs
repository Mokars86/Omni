const fs = require('fs');
const text = fs.readFileSync('src/main.js', 'utf8');
const lines = text.split('\n');

// Extract lines 586-750 (the return template literal of renderChatsTab)
// and try to parse incrementally
const start = 585; // line 586 (0-indexed)

for (let end = start + 5; end < 700; end++) {
  // Wrap in a function to make it parseable
  const chunk = lines.slice(start, end + 1).join('\n');
  const testCode = `function test(state) {\n${chunk}\n}`;
  const tmpFile = 'src/_test_chunk.mjs';
  fs.writeFileSync(tmpFile, testCode);
  
  const { execSync } = require('child_process');
  try {
    execSync(`node --check "${tmpFile}" 2>&1`, { encoding: 'utf8' });
    // If it parses, the template is still "open" which is fine
  } catch(e) {
    const output = e.stdout || e.stderr || '';
    if (output.includes('Unexpected token') && !output.includes('Unterminated template literal') && !output.includes('Unexpected end of input')) {
      console.log(`Syntax error appears when including up to line ${end + 1}:`);
      console.log(`  Error: ${output.split('\n').find(l => l.includes('SyntaxError') || l.includes('Unexpected'))?.trim()}`);
      console.log(`  Line ${end + 1}: ${lines[end].substring(0, 100)}`);
      console.log(`  Line ${end}: ${lines[end - 1].substring(0, 100)}`);
      console.log(`  Line ${end - 1}: ${lines[end - 2].substring(0, 100)}`);
      
      // Now bisect backwards to find exact breaking line
      for (let bisect = end; bisect > start; bisect--) {
        const chunk2 = lines.slice(start, bisect).join('\n');
        const testCode2 = `function test(state) {\n${chunk2}\n}`;
        fs.writeFileSync(tmpFile, testCode2);
        try {
          execSync(`node --check "${tmpFile}" 2>&1`, { encoding: 'utf8' });
          console.log(`\n>>> Last OK line: ${bisect} ("${lines[bisect - 1].trimStart().substring(0, 80)}")`);
          console.log(`>>> First BAD when adding line: ${bisect + 1} ("${lines[bisect].trimStart().substring(0, 80)}")`);
          break;
        } catch(e2) {
          // Still error, continue bisecting
        }
      }
      break;
    }
  }
}

try { fs.unlinkSync('src/_test_chunk.mjs'); } catch(e) {}
