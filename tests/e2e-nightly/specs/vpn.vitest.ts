import { afterAll, beforeEach, describe } from 'vitest';

import { setAllureOwner } from '../helpers/allure-owner';
import { session } from '../suite-session';
import { SESSION_READY_TIMEOUT_MS } from '../utils/time-utils';

import { defineConnectionAndLocationsTests } from './sections/connection-and-locations';
import { defineExclusionsAddRemoveTests } from './sections/exclusions-add-remove';
import { defineExclusionsImportExportTests } from './sections/exclusions-import-export';
import { defineExclusionsSearchAndServicesTests } from './sections/exclusions-search-and-services';
import { defineInstallAndLoginTests } from './sections/install-and-login';
import { defineLogoutTests } from './sections/logout';
import { defineProfilesTests } from './sections/profiles';
import { defineReportingDnsSettingsTests } from './sections/reporting-dns-settings';

describe('VPN Extension Tests', () => {
    beforeEach(async () => {
        await setAllureOwner();
    });

    afterAll(async () => {
        await session.close();
    });

    defineInstallAndLoginTests();

    describe('Logged-in session', () => {
        beforeEach(async () => {
            await session.ensureReady();
        }, SESSION_READY_TIMEOUT_MS);

        defineProfilesTests();
        defineConnectionAndLocationsTests();
        defineExclusionsAddRemoveTests();
        defineExclusionsSearchAndServicesTests();
        defineExclusionsImportExportTests();
        defineReportingDnsSettingsTests();
        defineLogoutTests();
    });
});
