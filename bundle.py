import pathlib

root = pathlib.Path('.')
html = (root / 'index.html').read_text(encoding='utf-8')
css = (root / 'styles.css').read_text(encoding='utf-8')

html = html.replace(
    '<link rel="stylesheet" href="styles.css" />',
    f'<style>\n{css}\n  </style>'
)

for mod in ['icons.js', 'default_voice.js', 'audio.js', 'gfx.js', 'models.js', 'audio_ui.js', 'game.js']:
    code = (root / 'js' / mod).read_text(encoding='utf-8')
    html = html.replace(
        f'<script src="js/{mod}"></script>',
        f'<script>\n{code}\n  </script>'
    )

out = root / 'clawd_run_v4.html'
out.write_text(html, encoding='utf-8')
print(f"BUNDLED OK -> {out.resolve()} ({out.stat().st_size:,} bytes)")
