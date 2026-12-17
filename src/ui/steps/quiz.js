import { h } from '../../core/dom.js';
import { formatInline } from '../../core/format.js';
import { quizProblems } from '../../content/validate.js';

const LETTERS = ['A', 'B', 'C', 'D'];

/**
 * "quiz" step: the last step of every module (public/json/quizzes/<quizId>.json).
 *
 * Completion rule: score at least `passScore`. Because it is the module's last
 * step, passing completes the module and unlocks the next one (Progress rules).
 * A lower score shows the result, clears every answer, and the quiz can be
 * retaken as often as needed. Only the score is shown after a failed try, not
 * which answers were wrong, because the retake asks the same questions.
 *
 * Unlike other steps, a quiz that cannot be loaded does NOT count as complete:
 * the pass requirement must never be skipped by a network problem. It offers a
 * reload instead (saved progress and the URL hash bring the user back here).
 *
 * Dev mode adds a "Skip quiz" button.
 */
export function renderQuiz({ step, label, container, quizzesById, dev, complete, isComplete, advance }) {
  const root = h('div', { class: 'quiz' });
  container.append(root);

  const skip = dev
    ? h('button', { class: 'glass-btn btn-sm quiz__skip', type: 'button', onClick: () => { complete(); advance(); } }, 'Skip quiz (dev)')
    : null;
  const header = h('div', { class: 'quiz__header' }, h('h2', { class: 'quiz__title' }, 'Quiz'), skip);
  const result = h('p', { class: 'quiz__result', role: 'status', tabindex: '-1', hidden: true });
  root.append(header, result);

  const showResult = (text, passed) => {
    result.textContent = text;
    result.classList.toggle('is-passed', passed);
    result.hidden = false;
  };

  if (isComplete()) {
    showResult('You passed this quiz.', true);
    return { dispose() {} };
  }

  const quiz = quizzesById.get(step.quizId);
  if (quizProblems(quiz).length > 0) {
    console.error(`[quiz] Step "${label}": quiz "${step.quizId}" is missing or invalid, so it cannot be taken.`);
    root.append(
      h('p', {}, 'This quiz could not be loaded.'),
      h('button', { class: 'glass-btn', type: 'button', onClick: () => location.reload() }, 'Try again'),
    );
    return { dispose() {} };
  }

  const { questions, passScore } = quiz;
  const total = questions.length;
  const answered = h('span', { class: 'quiz__answered' });
  const submit = h('button', { class: 'glass-btn btn-primary', type: 'submit' }, 'Submit answers');

  const form = h(
    'form',
    { class: 'quiz__form' },
    questions.map((q, qi) =>
      h(
        'fieldset',
        { class: 'quiz__question' },
        h('legend', { class: 'quiz__prompt' }, h('span', { class: 'quiz__number' }, `${qi + 1}.`), h('span', { html: formatInline(q.question) })),
        q.choices.map((choice, ci) =>
          h(
            'label',
            { class: 'quiz__choice' },
            h('input', { type: 'radio', name: `question-${qi}`, value: ci }),
            h('span', { class: 'quiz__letter', 'aria-hidden': 'true' }, LETTERS[ci]),
            h('span', { html: formatInline(choice) }),
          ),
        ),
      ),
    ),
    h('div', { class: 'quiz__footer' }, answered, submit),
  );

  /** The chosen index for each question, or null when it is unanswered. */
  const answers = () => {
    const data = new FormData(form);
    return questions.map((_, qi) => (data.has(`question-${qi}`) ? Number(data.get(`question-${qi}`)) : null));
  };

  const update = () => {
    const count = answers().filter((a) => a !== null).length;
    answered.textContent = `${count} of ${total} answered`;
    submit.disabled = count < total;
  };

  form.addEventListener('change', update);
  form.addEventListener('submit', (event) => {
    event.preventDefault(); // graded here; nothing is sent anywhere
    const given = answers();
    if (given.includes(null)) return;
    const score = questions.filter((q, qi) => q.correctIndex === given[qi]).length;
    if (score >= passScore) {
      showResult(`You scored ${score} out of ${total}. You passed.`, true);
      for (const field of form.querySelectorAll('fieldset')) field.disabled = true;
      form.querySelector('.quiz__footer').remove();
      complete();
    } else {
      showResult(`You scored ${score} out of ${total}. You need at least ${passScore} to pass. Your answers were cleared, so you can try again.`, false);
      form.reset();
      update();
    }
    container.scrollTop = 0;
    result.focus({ preventScroll: true });
  });

  root.append(h('p', { class: 'quiz__rule' }, `Answer all ${total} questions. You need at least ${passScore} correct to pass.`), form);
  update();
  return { dispose() {} };
}
