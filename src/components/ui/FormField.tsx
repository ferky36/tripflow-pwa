import React, { useId } from 'react';

interface FormFieldProps {
  label: string;
  error?: string;
  helperText?: string;
  required?: boolean;
  htmlFor?: string;
  children: React.ReactNode;
  className?: string;
}

export const FormField: React.FC<FormFieldProps> = ({
  label,
  error,
  helperText,
  required = false,
  htmlFor,
  children,
  className = '',
}) => {
  const autoId = useId();
  const fieldId = htmlFor ?? autoId;
  const messageId = `${fieldId}-msg`;

  return (
    <div className={`field-group ${className}`}>
      <label htmlFor={fieldId} className="field-label">
        {label}
        {required && (
          <span style={{ color: 'var(--status-danger)' }} aria-hidden="true">
            {' '}
            *
          </span>
        )}
      </label>

      {React.isValidElement(children)
        ? React.cloneElement(
            children as React.ReactElement<Record<string, unknown>>,
            {
              id: fieldId,
              'aria-invalid': Boolean(error) || undefined,
              'aria-describedby': error || helperText ? messageId : undefined,
            }
          )
        : children}

      {error ? (
        <p
          id={messageId}
          role="alert"
          className="text-xs font-medium"
          style={{ color: 'var(--status-danger)' }}
        >
          {error}
        </p>
      ) : (
        helperText && (
          <p id={messageId} className="text-xs" style={{ color: 'var(--text-muted)' }}>
            {helperText}
          </p>
        )
      )}
    </div>
  );
};
