'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';

interface SpecificationFormData {
  specLabel: string;
  description?: string;
  unit?: string;
  minValue?: number;
  maxValue?: number;
  tolerance?: string; // e.g., "±0.5%" or "±2mm"
  language?: string;
}

interface Specification {
  id: string;
  productId: string;
  specLabel: string;
  description?: string;
  unit?: string;
  minValue?: number;
  maxValue?: number;
  tolerance?: string;
  language?: string;
  createdAt: Date;
}

interface SpecificationFormProps {
  productId: string;
  specifications: Specification[];
  onSuccess: (specs: Specification[]) => void;
  onCancel: () => void;
  loading: boolean;
}

export default function SpecificationForm({
  productId,
  specifications,
  onSuccess,
  onCancel,
  loading,
}: SpecificationFormProps) {
  const router = useRouter();
  const [formData, setFormData] = useState<SpecificationFormData>({
    specLabel: '',
    description: '',
    unit: '',
    minValue: undefined,
    maxValue: undefined,
    tolerance: undefined,
    language: 'en',
  });
  const [savedSpecs, setSavedSpecs] = useState<Specification[]>(specifications);

  useEffect(() => {
    // Find and fill form with first spec for editing
    const existing = specifications.find((s) => s.id === specifications[0]?.id);
    if (existing) {
      setFormData({
        specLabel: existing.specLabel || '',
        description: existing.description || undefined,
        unit: existing.unit || undefined,
        minValue: existing.minValue !== undefined ? existing.minValue : undefined,
        maxValue: existing.maxValue !== undefined ? existing.maxValue : undefined,
        tolerance: existing.tolerance || undefined,
        language: existing.language || 'en',
      });
    }
  }, [specifications]);

  const handleSave = async () => {
    try {
      await fetch(`${process.env.NEXT_PUBLIC_API_URL}/products/${productId}/specifications`, {
        method: formData.id ? 'PUT' : 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(formData),
      });

      setSavedSpecs(prev =>
        formData.id
          ? prev.map(s => s.id === parseInt(formData.id) ? { ...s, ...formData } : s)
          : [...prev, {
              id: Date.now().toString(),
              productId,
              specLabel: formData.specLabel,
              description: formData.description,
              unit: formData.unit,
              minValue: formData.minValue,
              maxValue: formData.maxValue,
              tolerance: formData.tolerance,
              language: formData.language,
              createdAt: new Date(),
            }]
      );

      onSuccess(savedSpecs);
    } catch (error) {
      console.error('Error saving specification:', error);
    }
  };

  const handleDelete = async (id: string, label: string) => {
    if (!window.confirm(`Are you sure you want to delete "${label}"?`)) return;

    try {
      await fetch(`${process.env.NEXT_PUBLIC_API_URL}/products/${productId}/specifications/${id}`, {
        method: 'DELETE',
      });

      setSavedSpecs(prev => prev.filter((s) => s.id !== id));
      onCancel();
    } catch (error) {
      console.error('Error deleting specification:', error);
    }
  };

  return (
    <div className="bg-white dark:bg-gray-800 rounded-lg shadow-md p-6 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between border-b pb-4">
        <h2 className="text-xl font-semibold text-gray-900 dark:text-white">
          Product Specifications
        </h2>
        <div className="flex items-center gap-2">
          <Link href={`/products/${productId}/detail`} className="text-blue-600 hover:underline text-sm">
            View Details →
          </Link>
          <span className="text-gray-500 dark:text-gray-400 text-sm">(Product ID: {productId})</span>
        </div>
      </div>

      {/* Specification Form */}
      <div className="space-y-4">
        <h3 className="text-lg font-medium text-gray-900 dark:text-white">Add/Edit Specification</h3>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Spec Label */}
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
              Specification Label
            </label>
            <input
              type="text"
              value={formData.specLabel}
              onChange={(e) => setFormData({ ...formData, specLabel: e.target.value })}
              className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500 dark:bg-gray-700 dark:text-white"
              placeholder="e.g., Fiber Diameter"
            />
          </div>

          {/* Unit */}
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
              Unit (optional)
            </label>
            <input
              type="text"
              value={formData.unit}
              onChange={(e) => setFormData({ ...formData, unit: e.target.value })}
              className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500 dark:bg-gray-700 dark:text-white"
              placeholder="e.g., microns, mm"
            />
          </div>

          {/* Min Value */}
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
              Minimum Value (optional)
            </label>
            <input
              type="number"
              value={formData.minValue ?? ''}
              onChange={(e) => setFormData({ ...formData, minValue: parseFloat(e.target.value) })}
              className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500 dark:bg-gray-700 dark:text-white"
              placeholder="e.g., 15"
            />
          </div>

          {/* Max Value */}
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
              Maximum Value (optional)
            </label>
            <input
              type="number"
              value={formData.maxValue ?? ''}
              onChange={(e) => setFormData({ ...formData, maxValue: parseFloat(e.target.value) })}
              className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500 dark:bg-gray-700 dark:text-white"
              placeholder="e.g., 20"
            />
          </div>

          {/* Tolerance */}
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
              Tolerance (optional)
            </label>
            <input
              type="text"
              value={formData.tolerance ?? ''}
              onChange={(e) => setFormData({ ...formData, tolerance: e.target.value })}
              className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500 dark:bg-gray-700 dark:text-white"
              placeholder="e.g., ±0.5%, ±2mm"
            />
          </div>

          {/* Description */}
          <div className="md:col-span-2">
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
              Description (optional)
            </label>
            <textarea
              value={formData.description ?? ''}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500 dark:bg-gray-700 dark:text-white"
              rows={3}
              placeholder="Additional notes about this specification..."
            />
          </div>
        </div>

        {/* Form Actions */}
        <div className="flex justify-end gap-3 pt-4 border-t">
          <button
            onClick={() => {
              setFormData({
                specLabel: '',
                description: '',
                unit: '',
                minValue: undefined,
                maxValue: undefined,
                tolerance: undefined,
                language: 'en',
              });
            }}
            className="px-4 py-2 text-sm font-medium text-gray-700 dark:text-gray-300 bg-white dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm hover:bg-gray-50 dark:hover:bg-gray-600 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            disabled={loading || !formData.specLabel}
            className="px-4 py-2 text-sm font-medium text-white bg-blue-600 border border-transparent rounded-md shadow-sm hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {loading ? 'Saving...' : formData.id ? 'Update Specification' : 'Add Specification'}
          </button>
        </div>
      </div>

      {/* Specifications List */}
      <div className="mt-6">
        <h3 className="text-lg font-medium text-gray-900 dark:text-white mb-4">
          Current Specifications ({savedSpecs.length})
        </h3>

        {savedSpecs.length === 0 ? (
          <p className="text-sm text-gray-500 dark:text-gray-400">
            No specifications defined for this product yet.
          </p>
        ) : (
          <div className="space-y-3">
            {savedSpecs.map((spec, idx) => (
              <div
                key={spec.id}
                className="bg-gray-50 dark:bg-gray-750 rounded-lg p-4 border border-gray-200 dark:border-gray-600"
              >
                <div className="flex items-start justify-between">
                  <div className="flex-1 space-y-2">
                    <p className="text-sm font-medium text-gray-900 dark:text-white">
                      {spec.specLabel || 'Untitled Specification'}
                    </p>
                    {spec.description && (
                      <p className="text-sm text-gray-600 dark:text-gray-400">
                        {spec.description}
                      </p>
                    )}
                    {spec.unit && (
                      <span className="inline-block px-2 py-0.5 text-xs bg-blue-100 dark:bg-blue-900 text-blue-800 dark:text-blue-200 rounded-full mt-1">
                        {spec.unit}
                      </span>
                    )}
                  </div>
                  <button
                    onClick={() => handleDelete(spec.id, spec.specLabel)}
                    className="ml-3 inline-flex items-center px-3 py-1 border border-transparent text-xs font-medium rounded-md shadow-sm text-red-600 bg-red-50 hover:bg-red-100 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-red-500"
                  >
                    Delete
                  </button>
                </div>

                {spec.minValue !== undefined && spec.maxValue !== undefined && (
                  <div className="mt-3 text-sm text-gray-600 dark:text-gray-400">
                    Range: {spec.minValue} to {spec.maxValue} {spec.unit || ''}
                  </div>
                )}

                {spec.tolerance && (
                  <div className="mt-2 text-sm text-gray-600 dark:text-gray-400">
                    Tolerance: {spec.tolerance}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Help Text */}
      <div className="text-sm text-gray-500 dark:text-gray-400 mt-6 pt-6 border-t">
        <strong>Tip:</strong> Specifications can be used to filter and search products in the catalog. 
        Multiple specifications per product are supported for comprehensive quality management.
      </div>
    </div>
  );
}
