import config from '../../playwright.config';
import path from 'node:path';
export default {...config,reporter:"line",webServer:undefined,testDir:path.resolve('tests/e2e'),use:{...config.use,ignoreHTTPSErrors:true,extraHTTPHeaders:undefined,trace:'off'}};
