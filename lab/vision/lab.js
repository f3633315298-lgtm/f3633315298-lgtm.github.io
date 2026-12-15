(() => {
  'use strict';
  const byId = (id) => document.getElementById(id);
  const model = window.VisionModel;
  const gallery = byId('gallery');
  const mistakeButton = byId('mistake');
  const percent = new Intl.NumberFormat('zh-CN', {style: 'percent', maximumFractionDigits: 1});
  const count = new Intl.NumberFormat('zh-CN');

  function showError() {
    byId('instrument').hidden = true;
    mistakeButton.hidden = true;
    gallery.replaceChildren();
    const error = byId('error');
    error.textContent = '模型没有载入。请刷新页面，再选择一张笔迹。';
    error.hidden = false;
  }

  function drawDigit(canvas, pixels, thumbnail) {
    const ctx = canvas.getContext('2d');
    const cell = canvas.width / 8;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (!thumbnail) {
      ctx.fillStyle = '#41615d';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    pixels.forEach((pixel, i) => {
      const amount = pixel / 16;
      if (thumbnail) {
        ctx.fillStyle = `rgba(22, 68, 59, ${amount})`;
      } else {
        const red = Math.round(19 + 198 * amount);
        const green = Math.round(50 + 205 * amount);
        const blue = Math.round(58 + 158 * amount);
        ctx.fillStyle = `rgb(${red},${green},${blue})`;
      }
      const gap = thumbnail ? 0 : 1;
      ctx.fillRect((i % 8) * cell, Math.floor(i / 8) * cell, cell - gap, cell - gap);
    });
  }

  function showScores(predictions) {
    const rows = predictions.slice(0, 3).map(({label, probability}) => {
      const row = document.createElement('li');
      row.className = 'score';
      const name = document.createElement('span');
      name.textContent = String(label);
      const track = document.createElement('span');
      track.className = 'track';
      track.setAttribute('aria-hidden', 'true');
      const fill = document.createElement('span');
      fill.className = 'fill';
      fill.style.width = `${probability * 100}%`;
      track.append(fill);
      const value = document.createElement('span');
      value.className = 'value';
      value.textContent = probability > 0 && probability < .001 ? '<0.1%' : percent.format(probability);
      row.append(name, track, value);
      return row;
    });
    byId('scores').replaceChildren(...rows);
  }

  function select(index, announce = true) {
    const sample = model.samples[index];
    const predictions = model.predict(sample.pixels);
    const first = predictions[0].label;
    const correct = first === sample.label;
    const buttons = Array.from(gallery.children);
    buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(i === index)));
    drawDigit(byId('digit'), sample.pixels, false);
    byId('digit').setAttribute('aria-label', `笔迹 ${index + 1}，手写数字 ${sample.label} 的像素图`);
    byId('sample-position').textContent = `笔迹 ${index + 1} / ${buttons.length}`;
    byId('prediction').textContent = String(first);
    byId('outcome').textContent = correct ? '识别正确' : '这次认错了';
    byId('outcome').dataset.correct = String(correct);
    byId('truth').textContent = `实际数字 ${sample.label}`;
    byId('note').textContent = sample.note;
    showScores(predictions);
    if (announce) {
      byId('announcement').textContent = `笔迹 ${index + 1}。模型首选 ${first}，得分 ${percent.format(predictions[0].probability)}，实际数字 ${sample.label}。${sample.note}`;
    }
  }

  function makeSampleButton(sample, index) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'sample';
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 32;
    canvas.setAttribute('aria-hidden', 'true');
    drawDigit(canvas, sample.pixels, true);
    const label = document.createElement('span');
    label.textContent = `笔迹 ${index + 1}`;
    button.append(canvas, label);
    button.addEventListener('click', () => select(index));
    return button;
  }

  try {
    const buttons = model.samples.map(makeSampleButton);
    gallery.replaceChildren(...buttons);
    select(0, false);
    byId('instrument').hidden = false;
    const mistake = model.samples.findIndex(sample => model.predict(sample.pixels)[0].label !== sample.label);
    if (mistake >= 0) {
      mistakeButton.hidden = false;
      mistakeButton.addEventListener('click', () => {
        select(mistake);
        buttons[mistake].focus({preventScroll: true});
      });
    }
    const {trainCount, testCount, correctCount} = model.info;
    const evaluation = byId('evaluation');
    evaluation.textContent = `这个小网络在 ${count.format(trainCount)} 张笔迹上训练。在另外一组书写者留下的 ${count.format(testCount)} 张样本中，它认对了 ${count.format(correctCount)} 张。上面的笔迹均选自这组测试样本。`;
    evaluation.hidden = false;
  } catch {
    showError();
  }
})();
