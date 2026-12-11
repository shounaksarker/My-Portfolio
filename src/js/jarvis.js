/**
 * Jarvis panel — native dialog, curated local answers, optional voice.
 *
 * Input and output voice are feature-detected separately and only start after
 * a visitor gesture. Speech input puts its transcript in the editable field
 * and waits for Send. Nothing is recorded or stored by this site.
 */

import { detectLanguage, matchIntent, answerFor, STARTERS, chooseAmbiguous } from './jarvis-intents.js';

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

export function createJarvis({ dialog, log, input, form, closeButton, listenButton, speakButton, stopButton, status }) {
  let opener = null;
  let recognition = null;
  let speaking = false;

  const SpeechRecognition =
    typeof window !== 'undefined'
      ? window.SpeechRecognition || window.webkitSpeechRecognition
      : null;
  const canListen = Boolean(SpeechRecognition);
  const canSpeak = typeof window !== 'undefined' && 'speechSynthesis' in window;

  function setStatus(message) {
    if (status) status.textContent = message || '';
  }

  function bubble(message, variant, lang) {
    const node = el('div', `jarvis__message jarvis__message--${variant}`);
    if (lang) node.setAttribute('lang', lang);
    node.textContent = message;
    log.append(node);
    log.scrollTop = log.scrollHeight;
    return node;
  }

  function bubbleWithLink(message, link, lang) {
    const node = el('div', 'jarvis__message jarvis__message--bot');
    if (lang) node.setAttribute('lang', lang);
    node.append(document.createTextNode(message + ' '));
    const a = el('a', null, link.label);
    a.href = link.href;
    node.append(a);
    log.append(node);
    log.scrollTop = log.scrollHeight;
    return node;
  }

  function addStarters() {
    const block = el('div');
    for (const starter of STARTERS) {
      const button = el('button', 'jarvis__starter', starter.text);
      button.type = 'button';
      if (starter.lang === 'bn') button.setAttribute('lang', 'bn');
      button.addEventListener('click', () => {
        input.value = starter.text;
        submit();
      });
      block.append(button);
    }
    log.append(block);
  }

  function open(prefill) {
    if (!dialog) return;
    opener = document.activeElement;
    if (!dialog.open) dialog.showModal();
    if (prefill) input.value = prefill;
    if (!log.childElementCount) {
      bubble('Ask me anything about Shounak’s work. I answer from what is on this site.', 'bot', 'en');
      addStarters();
    }
    input.focus({ preventScroll: true });
  }

  function close() {
    stopVoice();
    if (dialog?.open) dialog.close();
  }

  function submit() {
    const question = input.value.trim();
    if (!question) return;
    bubble(question, 'user', detectLanguage(question));
    input.value = '';

    const language = detectLanguage(question);
    const match = matchIntent(question);

    if (!match) {
      bubbleWithLink(
        language === 'bn'
          ? 'ঠিক বুঝতে পারলাম না। নিচের প্রশ্নগুলোর একটি বেছে নিন, অথবা “Pathao”, “projects”, “education” বা “contact” লিখুন।'
          : 'I did not quite catch that. Pick one of the questions above, or try “Pathao”, “projects”, “education” or “contact”.',
        { href: '/#terminal', label: language === 'bn' ? 'টার্মিনাল খুলুন' : 'Open the terminal' },
        language,
      );
      return;
    }

    const ambiguous = chooseAmbiguous(match.ranked);
    if (ambiguous && match.score < 12) {
      const node = el('div', 'jarvis__message jarvis__message--bot');
      if (language === 'bn') node.setAttribute('lang', 'bn');
      node.append(
        document.createTextNode(
          language === 'bn' ? 'আপনার প্রশ্নটি দুটি জায়গায় লাগছে। কোনটি চান?' : 'Your question could be about two things. Which one?',
        ),
      );
      for (const intent of ambiguous) {
        const answer = answerFor(intent.id, language);
        const button = el('button', 'jarvis__starter', answer.text.split('.')[0] + '.');
        button.type = 'button';
        button.addEventListener('click', () => {
          node.remove();
          bubbleWithLink(answer.text, answer.link, language);
        });
        node.append(button);
      }
      log.append(node);
      log.scrollTop = log.scrollHeight;
      return;
    }

    const answer = answerFor(match.best.id, language);
    bubbleWithLink(answer.text, answer.link, language);
  }

  /* ---------- Voice ---------- */

  function stopVoice() {
    if (recognition) {
      try {
        recognition.abort();
      } catch {
        /* the recogniser may already be stopped */
      }
      recognition = null;
    }
    if (speaking && canSpeak) {
      window.speechSynthesis.cancel();
      speaking = false;
    }
    if (listenButton) listenButton.dataset.active = 'false';
    if (stopButton) stopButton.disabled = true;
  }

  function startListening() {
    if (!canListen) {
      setStatus('Speech input is not available in this browser.');
      return;
    }
    if (recognition) {
      stopVoice();
      return;
    }
    setStatus('Listening… your browser handles the audio.');
    if (stopButton) stopButton.disabled = false;
    if (listenButton) listenButton.dataset.active = 'true';

    recognition = new SpeechRecognition();
    recognition.lang = 'en-US';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.addEventListener('result', (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript || '';
      if (transcript) input.value = transcript;
      input.focus({ preventScroll: true });
      setStatus('Transcript added. Press Send when ready.');
    });

    recognition.addEventListener('error', (event) => {
      const reason = event.error;
      if (reason === 'not-allowed' || reason === 'service-not-allowed') {
        setStatus('Microphone permission was denied. Your typed text is preserved.');
      } else if (reason === 'no-speech') {
        setStatus('I did not hear anything. Try again or type your question.');
      } else if (reason === 'language-not-supported') {
        setStatus('That language is not supported here. Try English or Bangla.');
      } else {
        setStatus('Speech input failed. Your typed text is preserved.');
      }
      recognition = null;
      if (listenButton) listenButton.dataset.active = 'false';
      if (stopButton) stopButton.disabled = true;
    });

    recognition.addEventListener('end', () => {
      recognition = null;
      if (listenButton) listenButton.dataset.active = 'false';
      setStatus('');
    });

    try {
      recognition.start();
    } catch {
      recognition = null;
      setStatus('Speech input could not start. Try again or type your question.');
      if (stopButton) stopButton.disabled = true;
    }
  }

  function speakLastAnswer() {
    if (!canSpeak) {
      setStatus('Read aloud is not available in this browser.');
      return;
    }
    const messages = log.querySelectorAll('.jarvis__message--bot');
    const last = messages[messages.length - 1];
    if (!last) {
      setStatus('Ask a question first.');
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(last.textContent);
    utterance.onend = () => {
      speaking = false;
      if (stopButton) stopButton.disabled = true;
    };
    utterance.onerror = () => {
      speaking = false;
      if (stopButton) stopButton.disabled = true;
    };
    speaking = true;
    if (stopButton) stopButton.disabled = false;
    window.speechSynthesis.speak(utterance);
  }

  /* ---------- Wiring ---------- */

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    submit();
  });

  closeButton.addEventListener('click', close);

  dialog.addEventListener('close', () => {
    stopVoice();
    if (opener && typeof opener.focus === 'function') opener.focus();
    opener = null;
  });

  dialog.addEventListener('click', (event) => {
    // Click on the backdrop (the dialog element itself) closes the panel.
    if (event.target === dialog) close();
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && dialog.open) {
      event.preventDefault();
      close();
    }
  });

  if (listenButton) {
    listenButton.disabled = !canListen;
    if (!canListen) listenButton.title = 'Speech input is not supported by this browser.';
    listenButton.addEventListener('click', startListening);
  }

  if (speakButton) {
    speakButton.disabled = !canSpeak;
    if (!canSpeak) speakButton.title = 'Read aloud is not supported by this browser.';
    speakButton.addEventListener('click', speakLastAnswer);
  }

  if (stopButton) {
    stopButton.addEventListener('click', stopVoice);
  }

  return { open, close, submit };
}
