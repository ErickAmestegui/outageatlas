import { createWorkingProductServerWithOperator } from './product-server-with-operator.mjs';
import { integrity } from '../tools/p05-semantic-integrated-20261127/freeze.mjs';

if (!integrity()) throw Error('SOURCE_INTEGRITY');

const server = createWorkingProductServerWithOperator();
server.on('error', e => {
  console.error(e.code);
  process.exitCode = 1;
});
server.listen(8126, '127.0.0.1', () => console.log('OutageAtlas jury product http://127.0.0.1:8126/'));
