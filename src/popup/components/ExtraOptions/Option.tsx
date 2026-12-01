import React, { type ReactElement, type ReactNode } from 'react';

import classnames from 'classnames';

type OptionProps = {
    handler: () => void,
    text: string | ReactNode,
    addClassName: string | null,
    hasIndicator?: boolean,
};

export const Option = ({
    handler,
    text,
    addClassName,
    hasIndicator = false,
}: OptionProps): ReactElement => {
    const optionClasses = classnames(
        'button button--inline extra-options__item',
        { [`${addClassName}`]: !!addClassName },
        { 'extra-options__item--with-indicator': hasIndicator },
    );

    return (
        <button
            type="button"
            className={optionClasses}
            onClick={handler}
        >
            {text}
            {hasIndicator && <span className="extra-options__item-indicator" />}
        </button>
    );
};
