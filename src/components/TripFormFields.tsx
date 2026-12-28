import React from 'react';
import { useApp } from '../context/AppContext';
import { FormField } from './ui';

export interface TripFormValues {
  name: string;
  destination: string;
  startDate: string;
  daysCount: string;
  budgetTarget: string;
}

interface TripFormFieldsProps {
  values: TripFormValues;
  onChange: (patch: Partial<TripFormValues>) => void;
}

export const TripFormFields: React.FC<TripFormFieldsProps> = ({ values, onChange }) => {
  const { t } = useApp();

  return (
    <div className="space-y-3.5 pt-1">
      <FormField label={t('tripName')} required>
        <input
          type="text"
          className="field-input"
          value={values.name}
          onChange={(e) => onChange({ name: e.target.value })}
          placeholder={t('tripNamePlaceholder')}
        />
      </FormField>

      <FormField label={t('destination')}>
        <input
          type="text"
          className="field-input"
          value={values.destination}
          onChange={(e) => onChange({ destination: e.target.value })}
          placeholder={t('destinationPlaceholder')}
        />
      </FormField>

      <div className="grid grid-cols-2 gap-3">
        <FormField label={t('startDate')}>
          <input
            type="date"
            className="field-input"
            value={values.startDate}
            onChange={(e) => onChange({ startDate: e.target.value })}
          />
        </FormField>

        <FormField label={t('daysCount')}>
          <input
            type="number"
            inputMode="numeric"
            min={1}
            max={30}
            className="field-input"
            value={values.daysCount}
            onChange={(e) => onChange({ daysCount: e.target.value })}
          />
        </FormField>
      </div>

      <FormField label={t('budgetTarget')}>
        <input
          type="number"
          inputMode="numeric"
          min={0}
          className="field-input"
          value={values.budgetTarget}
          onChange={(e) => onChange({ budgetTarget: e.target.value })}
        />
      </FormField>
    </div>
  );
};
