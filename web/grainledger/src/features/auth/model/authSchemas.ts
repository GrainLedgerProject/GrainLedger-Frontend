import { z } from 'zod';

export function createSignInSchema(language = 'vi') {
  const isEn = language.startsWith('en');
  return z.object({
    email: z
      .string()
      .min(1, isEn ? 'Email is required.' : 'Email không được để trống.')
      .email(isEn ? 'Invalid email address format.' : 'Định dạng email không hợp lệ.'),
    password: z
      .string()
      .min(8, isEn ? 'Password must be at least 8 characters.' : 'Mật khẩu phải có ít nhất 8 ký tự.'),
    rememberMe: z.boolean(),
  });
}

export const signInSchema = createSignInSchema('vi');

export type SignInFormValues = z.infer<typeof signInSchema>;

export function createAcceptInvitationSchema(language = 'vi') {
  const isEn = language.startsWith('en');
  return z
    .object({
      password: z
        .string()
        .min(12, isEn ? 'Password must be at least 12 characters.' : 'Mật khẩu phải có tối thiểu 12 ký tự.')
        .regex(/[A-Z]/, isEn ? 'Password must include at least 1 uppercase letter.' : 'Mật khẩu phải chứa ít nhất 1 chữ in hoa.')
        .regex(/[a-z]/, isEn ? 'Password must include at least 1 lowercase letter.' : 'Mật khẩu phải chứa ít nhất 1 chữ thường.')
        .regex(/[0-9]/, isEn ? 'Password must include at least 1 digit.' : 'Mật khẩu phải chứa ít nhất 1 chữ số.')
        .regex(/[^A-Za-z0-9]/, isEn ? 'Password must include at least 1 special character.' : 'Mật khẩu phải chứa ít nhất 1 ký tự đặc biệt.'),
      confirmPassword: z.string().min(1, isEn ? 'Please confirm your password.' : 'Vui lòng xác nhận mật khẩu.'),
    })
    .refine((data) => data.password === data.confirmPassword, {
      message: isEn ? 'Passwords do not match.' : 'Mật khẩu xác nhận không khớp.',
      path: ['confirmPassword'],
    });
}

export const acceptInvitationSchema = createAcceptInvitationSchema('vi');

export type AcceptInvitationFormValues = z.infer<typeof acceptInvitationSchema>;

export function createChangePasswordSchema(language = 'vi') {
  const isEn = language.startsWith('en');
  return z
    .object({
      currentPassword: z.string().min(1, isEn ? 'Please enter your current password.' : 'Vui lòng nhập mật khẩu hiện tại.'),
      newPassword: z
        .string()
        .min(12, isEn ? 'New password must be at least 12 characters.' : 'Mật khẩu mới phải có tối thiểu 12 ký tự.')
        .regex(/[A-Z]/, isEn ? 'Password must include at least 1 uppercase letter.' : 'Mật khẩu phải chứa ít nhất 1 chữ in hoa.')
        .regex(/[a-z]/, isEn ? 'Password must include at least 1 lowercase letter.' : 'Mật khẩu phải chứa ít nhất 1 chữ thường.')
        .regex(/[0-9]/, isEn ? 'Password must include at least 1 digit.' : 'Mật khẩu phải chứa ít nhất 1 chữ số.')
        .regex(/[^A-Za-z0-9]/, isEn ? 'Password must include at least 1 special character.' : 'Mật khẩu phải chứa ít nhất 1 ký tự đặc biệt.'),
      confirmNewPassword: z.string().min(1, isEn ? 'Please confirm your new password.' : 'Vui lòng xác nhận lại mật khẩu mới.'),
    })
    .refine((data) => data.newPassword === data.confirmNewPassword, {
      message: isEn ? 'Passwords do not match.' : 'Mật khẩu xác nhận không khớp.',
      path: ['confirmNewPassword'],
    })
    .refine((data) => data.currentPassword !== data.newPassword, {
      message: isEn ? 'New password must differ from current password.' : 'Mật khẩu mới phải khác mật khẩu hiện tại.',
      path: ['newPassword'],
    });
}

export const changePasswordSchema = createChangePasswordSchema('vi');

export type ChangePasswordFormValues = z.infer<typeof changePasswordSchema>;

export function createEditProfileSchema(language = 'vi') {
  const isEn = language.startsWith('en');
  return z.object({
    displayName: z
      .string()
      .min(2, isEn ? 'Display name must be at least 2 characters.' : 'Họ và tên phải có ít nhất 2 ký tự.')
      .max(120, isEn ? 'Display name must be at most 120 characters.' : 'Họ và tên tối đa 120 ký tự.'),
    language: z.enum(['vi', 'en']),
    phoneNumber: z
      .string()
      .optional()
      .refine(
        (val) => !val || val.trim().length <= 32,
        isEn ? 'Phone number must be at most 32 characters.' : 'Số điện thoại tối đa 32 ký tự.'
      ),
  });
}

export const editProfileSchema = createEditProfileSchema('vi');

export type EditProfileFormValues = z.infer<typeof editProfileSchema>;
