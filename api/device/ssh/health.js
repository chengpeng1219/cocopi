import { handleVercelRequest } from '../../../server/vercelHandler.js';

export const config = {
  api: {
    bodyParser: false
  }
};

export default handleVercelRequest;
