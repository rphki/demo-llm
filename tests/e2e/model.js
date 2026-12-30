// Steht im Testbau an der Stelle von src/engine/model.js, siehe vite.config.js.
import { createTestModel } from '../fixtures/model.js';

/** A test can set window.losses to the number of times the graphics chip gets lost. */
const lose = () => {
  if (window.losses > 0) {
    window.losses--;
    throw Object.assign(new Error('GPU device lost'), { name: 'DeviceLostError' });
  }
};

export function createModel() {
  const model = createTestModel();
  return {
    ...model,
    load: async () => lose(),
    restart: () => new Promise((resolve) => setTimeout(resolve, 500)).then(lose),
    generate: async (...args) => {
      lose();
      return model.generate(...args);
    },
  };
}
