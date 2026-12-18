// Entorno de Jest: jsdom + las APIs web que jsdom no trae y React Router necesita.
// Se toman de Node (este archivo corre en Node). AbortController/AbortSignal también
// vienen de Node: el Request de Node rechaza señales creadas por el AbortController de jsdom.
const JSDOMEnvironment = require('jest-environment-jsdom').default;

class JsdomWithFetchApis extends JSDOMEnvironment {
  constructor(...args) {
    super(...args);
    Object.assign(this.global, {
      Request,
      Response,
      Headers,
      AbortController,
      AbortSignal,
      TextEncoder,
      TextDecoder,
    });
  }
}

module.exports = JsdomWithFetchApis;
