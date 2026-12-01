import { notifier } from '../../common/notifier';
import { browserApi } from '../browserApi';
import { credentials } from '../credentials';

import { DesktopAppPromoService } from './desktopAppPromoService';

export const desktopAppPromoService = new DesktopAppPromoService({
    storage: browserApi.storage,
    notifier,
    credentials,
});
