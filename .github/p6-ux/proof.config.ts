import {defineConfig} from '@playwright/test';
import base from '../../playwright.config';
export default defineConfig({...base,
    testDir:'../../tests/e2e', reporter:[['line'],['./evidence.mjs']], retries:0, workers:1,
    use:{...base.use,baseURL:'https://127.0.0.1:3443',trace:'off',ignoreHTTPSErrors:true,extraHTTPHeaders:{'x-vercel-forwarded-for':'127.0.0.1'}}
});