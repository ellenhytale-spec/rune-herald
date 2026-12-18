// Forms for writing to the paper: shrinks pictures in the browser before they are sent,
// shows a small preview, and counts characters in the long answers.
(() => {
  const form = document.querySelector('form.wform[enctype]');
  if (!form) return;
  if (form.dataset.preview) form.addEventListener('submit', e => e.preventDefault());

  for (const box of form.querySelectorAll('.field.long')) {
    const ta = box.querySelector('textarea'), out = box.querySelector('.count');
    const update = () => { out.textContent = `${ta.value.length} / ${ta.maxLength}`; };
    ta.addEventListener('input', update);
    update();
  }

  const longest = name => name === 'avatar' ? 1000 : 1600;
  const encode = (canvas, type) => new Promise(done => canvas.toBlob(done, type, 0.85));
  for (const input of form.querySelectorAll('input[type=file]')) {
    input.addEventListener('change', async () => {
      const box = input.closest('.imgfield'), thumb = box.querySelector('.thumb'), note = box.querySelector('.imgnote');
      thumb.textContent = '';
      note.textContent = '';
      const file = input.files[0];
      if (!file) return;
      try {
        const bmp = await createImageBitmap(file);
        const k = Math.min(1, longest(input.name) / Math.max(bmp.width, bmp.height));
        const w = Math.round(bmp.width * k), h = Math.round(bmp.height * k);
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        canvas.getContext('2d').drawImage(bmp, 0, 0, w, h);
        let blob = await encode(canvas, 'image/webp');
        if (!blob || blob.type !== 'image/webp') blob = await encode(canvas, 'image/jpeg');
        const ext = blob.type === 'image/webp' ? '.webp' : '.jpg';
        const small = new File([blob], file.name.replace(/\.[^.]+$/, '') + ext, { type: blob.type });
        const list = new DataTransfer();
        list.items.add(small);
        input.files = list.files;
        const img = document.createElement('img');
        img.alt = '';
        img.src = URL.createObjectURL(small);
        thumb.append(img);
        note.textContent = `Ready: ${w} \u00d7 ${h} pixels, ${Math.round(small.size / 1024)} KB`;
      } catch {
        note.textContent = file.size > 1350000 ? 'This picture is too large. Please choose one under 1.3 MB.' : 'This picture will be sent as it is.';
      }
    });
  }

  form.addEventListener('submit', () => {
    const button = form.querySelector('button[type=submit]');
    if (button && !form.dataset.preview) { button.disabled = true; button.textContent = 'Sending\u2026'; }
  });
})();
