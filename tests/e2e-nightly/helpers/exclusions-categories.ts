import { expect } from 'vitest';

import { type ExclusionsPage } from '../pages/exclusions-page';
import { logger } from '../utils/logger';

/**
 * Expand every category from the "From the list" dialog and verify each one is
 * expanded, then assert every visible service icon renders at 24x24px.
 * Iterates sequentially because each click mutates the shared DOM state.
 *
 * @param exclusionsPage ExclusionsPage instance already on the From-the-list dialog.
 * @param categoryNames Category labels to expand.
 */
export async function verifyCategoriesExpanded(
    exclusionsPage: ExclusionsPage,
    categoryNames: string[],
): Promise<void> {
    await categoryNames.reduce(async (promise, category) => {
        await promise;
        await exclusionsPage.expandCategoryInList(category);
        const isExpanded = await exclusionsPage.isCategoryExpanded(category);
        logger.info(`Category "${category}" is expanded: ${isExpanded}`);
        expect(isExpanded).toBe(true);
    }, Promise.resolve());
    const iconDimensions = await exclusionsPage.getVisibleServiceIconDimensions();
    logger.info(`Checking ${iconDimensions.length} service icon sizes`);
    expect(iconDimensions.length).toBeGreaterThan(0);
    iconDimensions.forEach((icon) => {
        logger.info(`Icon "${icon.name}": ${icon.width}x${icon.height}`);
        expect(icon.width).toBe(24);
        expect(icon.height).toBe(24);
    });
}

/**
 * Click every category again to collapse it and verify each one is collapsed.
 * Iterates sequentially because each click mutates the shared DOM state.
 *
 * @param exclusionsPage ExclusionsPage instance already on the From-the-list dialog.
 * @param categoryNames Category labels to collapse.
 */
export async function verifyCategoriesCollapsed(
    exclusionsPage: ExclusionsPage,
    categoryNames: string[],
): Promise<void> {
    await categoryNames.reduce(async (promise, category) => {
        await promise;
        await exclusionsPage.expandCategoryInList(category);
        const isExpanded = await exclusionsPage.isCategoryExpanded(category);
        logger.info(`Category "${category}" is expanded after collapse click: ${isExpanded}`);
        expect(isExpanded).toBe(false);
    }, Promise.resolve());
}
