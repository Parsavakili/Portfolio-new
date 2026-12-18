import test from 'node:test';
import assert from 'node:assert/strict';
import {
  extractTitleFromSvg,
  getArtifactDownloadSpec,
  parseArtifactsFromMarkdown,
  prepareSandboxedHtmlDoc,
  sanitizeSvgCode,
  summarizeChatMessageForHistory,
} from './chatArtifacts';

test('parseArtifactsFromMarkdown extracts complete <artifact> blocks alongside surrounding Markdown', () => {
  const input = [
    'این شبیه‌ساز تعاملی مبدل Buck است:',
    '',
    '<artifact id="buck-sim" type="html" title="شبیه‌ساز مبدل Buck">',
    '<!DOCTYPE html><html><body><canvas id="c"></canvas><script>console.log(1)</script></body></html>',
    '</artifact>',
    '',
    'می‌تونی اسلایدر **Duty Cycle** رو تغییر بدی.',
  ].join('\n');

  const parsed = parseArtifactsFromMarkdown(input, { isStreaming: false, messageId: 'm1' });
  assert.equal(parsed.hasStreamingArtifact, false);
  assert.equal(parsed.artifacts.length, 1);
  assert.equal(parsed.artifacts[0].type, 'html');
  assert.equal(parsed.artifacts[0].title, 'شبیه‌ساز مبدل Buck');
  assert.equal(parsed.artifacts[0].isComplete, true);
  assert.ok(parsed.artifacts[0].code.includes('<canvas id="c"></canvas>'));

  assert.equal(parsed.segments.length, 3);
  assert.equal(parsed.segments[0].kind, 'markdown');
  assert.equal(parsed.segments[1].kind, 'artifact');
  assert.equal(parsed.segments[2].kind, 'markdown');
});

test('parseArtifactsFromMarkdown captures raw top-level SVG (without <artifact> tag) and extracts title', () => {
  const rawSvgSnippet = [
    'نمودار درخواستی شما:',
    '<svg viewBox="0 0 800 500" xmlns="http://www.w3.org/2000/svg">',
    '  <rect width="100%" height="100%" fill="#0D1117" rx="12"/>',
    '  <circle cx="400" cy="250" r="60" fill="#161B22" stroke="#58A6FF" stroke-width="3"/>',
    '  <text x="400" y="245" fill="#E6EDF3" font-size="16">Parsa Vakili</text>',
    '  <text x="400" y="265" fill="#58A6FF" font-size="12">EE &amp; Embedded</text>',
    '</svg>',
    'نکات فنی بالا را بررسی کنید.',
  ].join('\n');

  const parsed = parseArtifactsFromMarkdown(rawSvgSnippet, { isStreaming: false, messageId: 'm_raw_svg' });
  assert.equal(parsed.artifacts.length, 1);
  assert.equal(parsed.artifacts[0].type, 'svg');
  assert.equal(parsed.artifacts[0].title, 'Parsa Vakili — EE & Embedded');
  assert.equal(parsed.artifacts[0].isComplete, true);
  assert.ok(parsed.artifacts[0].code.includes('Parsa Vakili'));

  assert.equal(parsed.segments.length, 3);
  assert.equal(parsed.segments[0].kind, 'markdown');
  assert.equal(parsed.segments[1].kind, 'artifact');
  assert.equal(parsed.segments[2].kind, 'markdown');
});

test('parseArtifactsFromMarkdown captures fenced ```svg, ```xml with SVG, and ```html', () => {
  const fencedSvg = '```svg\n<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="20"/></svg>\n```';
  const p1 = parseArtifactsFromMarkdown(fencedSvg);
  assert.equal(p1.artifacts.length, 1);
  assert.equal(p1.artifacts[0].type, 'svg');

  const fencedXml = '```xml\n<svg viewBox="0 0 200 100"><rect width="10" height="10"/></svg>\n```';
  const p2 = parseArtifactsFromMarkdown(fencedXml);
  assert.equal(p2.artifacts.length, 1);
  assert.equal(p2.artifacts[0].type, 'svg');

  const fencedHtml = '```html\n<!DOCTYPE html><html><body><canvas id="c"></canvas></body></html>\n```';
  const p3 = parseArtifactsFromMarkdown(fencedHtml);
  assert.equal(p3.artifacts.length, 1);
  assert.equal(p3.artifacts[0].type, 'html');
});

test('parseArtifactsFromMarkdown hides partial streaming raw <svg> body until closed', () => {
  const streamingText =
    'در حال رسم مدار:\n\n<svg viewBox="0 0 800 500">\n<rect width="100%" height="100%" fill="#0D1117"/>';
  const streamingParsed = parseArtifactsFromMarkdown(streamingText, {
    isStreaming: true,
    messageId: 'm_stream_raw',
  });
  assert.equal(streamingParsed.hasStreamingArtifact, true);
  assert.equal(streamingParsed.artifacts.length, 1);
  assert.equal(streamingParsed.artifacts[0].isComplete, false);
  assert.equal(streamingParsed.artifacts[0].type, 'svg');
  assert.equal(streamingParsed.segments[0].kind, 'markdown');
  assert.ok(!streamingParsed.segments[0].content.includes('<svg'));
});

test('parseArtifactsFromMarkdown hides partial streaming <artifact> body until closed and promotes mermaid fences', () => {
  const streamingText =
    'در حال رسم مدار:\n\n<artifact type="svg" title="Buck Circuit">\n<svg width="200" height="100"><rect';
  const streamingParsed = parseArtifactsFromMarkdown(streamingText, {
    isStreaming: true,
    messageId: 'm2',
  });
  assert.equal(streamingParsed.hasStreamingArtifact, true);
  assert.equal(streamingParsed.artifacts.length, 1);
  assert.equal(streamingParsed.artifacts[0].isComplete, false);
  assert.equal(streamingParsed.artifacts[0].type, 'svg');
  assert.equal(streamingParsed.segments[0].kind, 'markdown');
  assert.ok(!streamingParsed.segments[0].content.includes('<svg'));

  const withMermaid =
    'معماری سیستم:\n\n```mermaid\ngraph TD\n  A[Input 24V] --> B[Buck MOSFET]\n  B --> C[Output 5V]\n```\n';
  const mermaidParsed = parseArtifactsFromMarkdown(withMermaid, {
    isStreaming: false,
    messageId: 'm3',
  });
  assert.equal(mermaidParsed.artifacts.length, 1);
  assert.equal(mermaidParsed.artifacts[0].type, 'mermaid');
  assert.ok(mermaidParsed.artifacts[0].code.includes('graph TD'));
});

test('parseArtifactsFromMarkdown unwraps accidental inner code fences inside <artifact>', () => {
  const input = `<artifact type="svg" title="Schematic">
\`\`\`svg
<svg width="300" height="150"><circle cx="50" cy="50" r="20"/></svg>
\`\`\`
</artifact>`;
  const parsed = parseArtifactsFromMarkdown(input);
  assert.equal(parsed.artifacts[0].type, 'svg');
  assert.ok(parsed.artifacts[0].code.startsWith('<svg'));
  assert.ok(!parsed.artifacts[0].code.includes('```'));
});

test('sanitizeSvgCode removes scripts, event handlers, foreignObject, and adds viewBox/xmlns', () => {
  const dirty =
    '<svg width="400" height="200" onload="alert(1)"><script>alert(2)</script><foreignObject><div>x</div></foreignObject><a xlink:href="javascript:alert(3)"><rect onclick="hack()" width="10" height="10"/></a></svg>';
  const clean = sanitizeSvgCode(dirty);
  assert.ok(!clean.includes('<script'));
  assert.ok(!clean.includes('foreignObject'));
  assert.ok(!clean.includes('onload'));
  assert.ok(!clean.includes('onclick'));
  assert.ok(!clean.includes('javascript:'));
  assert.ok(clean.includes('xmlns="http://www.w3.org/2000/svg"'));
  assert.ok(clean.includes('viewBox="0 0 400 200"'));
});

test('sanitizeSvgCode neutralizes slash-separated handlers, entity-encoded javascript URIs, and SMIL tags', () => {
  const slashHandler = sanitizeSvgCode('<svg/onload=alert(1)><title>t</title></svg>');
  assert.ok(!/onload/i.test(slashHandler), `Unexpected onload in: ${slashHandler}`);
  assert.ok(!/alert/i.test(slashHandler), `Unexpected alert in: ${slashHandler}`);
  assert.ok(slashHandler.includes('<title>t</title>'));
  assert.ok(slashHandler.includes('xmlns="http://www.w3.org/2000/svg"'));

  const entityHref = sanitizeSvgCode(
    '<svg><a href="&#106;avascript:alert(1)"><text>click</text></a><a xlink:href="java&#x09;script:alert(2)"><text>x</text></a></svg>'
  );
  assert.ok(!/href/i.test(entityHref), `Unexpected href in: ${entityHref}`);
  assert.ok(!/javascript/i.test(entityHref), `Unexpected javascript in: ${entityHref}`);
  assert.ok(entityHref.includes('<text>click</text>'));

  const smilSet = sanitizeSvgCode(
    '<svg><set attributeName="onload" to="alert(1)"/><animate attributeName="href" values="javascript:alert(2)"/><rect width="10" height="10" fill="#fff"/></svg>'
  );
  assert.ok(!/<set/i.test(smilSet), `Unexpected <set> in: ${smilSet}`);
  assert.ok(!/<animate/i.test(smilSet), `Unexpected <animate> in: ${smilSet}`);
  assert.ok(!/onload/i.test(smilSet), `Unexpected onload in: ${smilSet}`);
  assert.ok(!/alert/i.test(smilSet), `Unexpected alert in: ${smilSet}`);
  assert.ok(smilSet.includes('<rect width="10" height="10" fill="#fff"/>'));

  const styleAndScriptSubtree = sanitizeSvgCode(
    '<svg><style>body{background:url(javascript:alert(1))}</style><script>alert(1)</script><use href="https://evil.test/x.svg#a"/><image href="data:image/svg+xml;base64,PHN2Zz4="/></svg>'
  );
  assert.ok(!/<style/i.test(styleAndScriptSubtree));
  assert.ok(!/<script/i.test(styleAndScriptSubtree));
  assert.ok(!/evil\.test/i.test(styleAndScriptSubtree));
  assert.ok(!/svg\+xml/i.test(styleAndScriptSubtree));
});

test('prepareSandboxedHtmlDoc strips external CDN script tags while keeping inline scripts and wrapping fragments', () => {
  const doc =
    '<html><head><title>Plot</title><script src="https://cdn.jsdelivr.net/npm/chart.js"></script></head><body><canvas id="plot"></canvas><script>const x = 1;</script></body></html>';
  const prepared = prepareSandboxedHtmlDoc(doc);
  assert.ok(!prepared.includes('cdn.jsdelivr.net'));
  assert.ok(prepared.includes('const x = 1;'));
  assert.ok(prepared.includes('ai-artifact-base-css'));

  const fragment = prepareSandboxedHtmlDoc('<div>Hello</div><script>window.ok=1;</script>');
  assert.ok(fragment.startsWith('<!DOCTYPE html>'));
  assert.ok(fragment.includes('window.ok=1;'));
});

test('getArtifactDownloadSpec & summarizeChatMessageForHistory return clean metadata', () => {
  const spec = getArtifactDownloadSpec({
    id: 'a1',
    type: 'svg',
    title: 'Buck Topology!',
    code: '<svg width="100" height="50"></svg>',
    isComplete: true,
  });
  assert.equal(spec.filename, 'buck-topology.svg');
  assert.equal(spec.mimeType, 'image/svg+xml;charset=utf-8');

  const summary = summarizeChatMessageForHistory(
    'توضیح کوتاه\n<artifact type="html" title="Chart"><html>very long code...</html></artifact>'
  );
  assert.ok(summary.includes('[Generated Artifact: title="Chart" type="html"'));

  const rawSvgSummary = summarizeChatMessageForHistory(
    'پیش‌نمایش:\n<svg viewBox="0 0 100 100"><text>Parsa Vakili</text></svg>'
  );
  assert.ok(rawSvgSummary.includes('[Generated Vector Diagram: "Parsa Vakili"]'));
});
