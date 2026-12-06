import { setLoggerFactory } from 'dlna-legacy';
import { createModuleLogger } from './logger';
setLoggerFactory(createModuleLogger);
