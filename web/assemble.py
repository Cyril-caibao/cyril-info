from pathlib import Path
import sys
root = Path(__file__).resolve().parent
out = Path(sys.argv[1]) if len(sys.argv) > 1 else root / 'CyrilInfo.html'
shell = (root/'shell.html').read_text(encoding='utf-8')
style = (root/'style.css').read_text(encoding='utf-8') + '\n' + (root/'extra.css').read_text(encoding='utf-8')
parts = ['js0_catalog.js','js0a_wasm.js','js2a_logos.js','js1_core.js','js2a_classic.js','js2_canvas.js','js2b_perf.js','js2z_zones.js','js3_metrics.js','js4_findings.js','js5_report.js','js6_project.js']
js = '\n'.join((root/p).read_text(encoding='utf-8') for p in parts)
bundle = "(function(){\n'use strict';\n" + js + "\n})();\n"
(root/'app.bundle.js').write_text(bundle, encoding='utf-8')
html = shell.replace('/*__STYLE__*/', style).replace('/*__SCRIPT__*/', bundle)
out.write_text(html, encoding='utf-8')
print('assembled', out, 'bytes', out.stat().st_size)
