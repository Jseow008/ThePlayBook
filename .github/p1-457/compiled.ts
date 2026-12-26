import config from '../../playwright.config';
import path from 'node:path';
export default {...config,webServer:undefined,testDir:path.resolve('tests/e2e'),use:{...config.use,ignoreHTTPSErrors:true,trace:'off'}};
