"use client";

import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { AlertTriangle, Save } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Label } from "@/components/ui/label";

const fineSchema = z.object({
  fine_enabled: z.boolean(),
  fine_type: z.enum(["percentage", "fixed_per_share", "fixed_per_installment"]),
  fine_value: z.coerce.number().min(0),
});

type FineValues = z.infer<typeof fineSchema>;

interface FineSectionProps {
  settings: any;
  onUpdate: (value: any) => void;
  isAdmin: boolean;
  isSaving: boolean;
}

export function FineSection({ settings, onUpdate, isAdmin, isSaving }: FineSectionProps) {
  const form = useForm<FineValues>({
    resolver: zodResolver(fineSchema),
    defaultValues: {
      fine_enabled: true,
      fine_type: "fixed_per_installment",
      fine_value: 200,
    },
  });

  useEffect(() => {
    if (settings) {
      form.reset({
        fine_enabled: settings.fine_enabled ?? true,
        fine_type: settings.fine_type ?? "fixed_per_installment",
        fine_value: settings.fine_value ?? 200,
      });
    }
  }, [settings, form]);

  const fineType = form.watch("fine_type");

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <AlertTriangle className="h-5 w-5" />
          Fine Settings
        </CardTitle>
        <CardDescription>Configure automatic fine calculation settings</CardDescription>
      </CardHeader>
      <CardContent>
        <Form {...form}>
          <form
            onSubmit={form.handleSubmit((v) => onUpdate(v))}
            className="space-y-4"
          >
            <FormField
              control={form.control}
              name="fine_enabled"
              render={({ field }) => (
                <FormItem>
                  <div className="flex items-center gap-2">
                    <FormControl>
                      <Switch checked={field.value} onCheckedChange={field.onChange} disabled={!isAdmin} />
                    </FormControl>
                    <FormLabel>Enable Automatic Fines</FormLabel>
                  </div>
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="fine_type"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Fine Type</FormLabel>
                  <FormControl>
                    <RadioGroup value={field.value} onValueChange={field.onChange} disabled={!isAdmin} className="space-y-2">
                      <div className="flex items-center gap-2">
                        <RadioGroupItem value="percentage" id="percentage" />
                        <Label htmlFor="percentage">Percentage of installment</Label>
                      </div>
                      <div className="flex items-center gap-2">
                        <RadioGroupItem value="fixed_per_share" id="fixed_per_share" />
                        <Label htmlFor="fixed_per_share">Fixed amount per share</Label>
                      </div>
                      <div className="flex items-center gap-2">
                        <RadioGroupItem value="fixed_per_installment" id="fixed_per_installment" />
                        <Label htmlFor="fixed_per_installment">Fixed amount per installment</Label>
                      </div>
                    </RadioGroup>
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="fine_value"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>
                    {fineType === "percentage" ? "Fine %" : fineType === "fixed_per_share" ? "Fine per share (৳)" : "Fine per installment (৳)"}
                  </FormLabel>
                  <FormControl>
                    <Input type="number" min={0} {...field} disabled={!isAdmin} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            {isAdmin && (
              <div className="flex justify-end">
                <Button type="submit" disabled={isSaving}>
                  <Save className="h-4 w-4 mr-2" />
                  {isSaving ? "Saving..." : "Save Settings"}
                </Button>
              </div>
            )}
          </form>
        </Form>
      </CardContent>
    </Card>
  );
}