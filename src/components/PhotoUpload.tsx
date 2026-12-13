import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Camera, Upload, X } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';

interface PhotoUploadProps {
  currentAvatar?: string;
  onAvatarChange: (url: string) => Promise<void>;
  userName?: string;
}

export const PhotoUpload: React.FC<PhotoUploadProps> = ({ 
  currentAvatar, 
  onAvatarChange, 
  userName 
}) => {
  const [isUploading, setIsUploading] = useState(false);
  const { toast } = useToast();

  React.useEffect(() => {
    try {
      localStorage.removeItem('user-avatar');
    } catch {
      // Some browsers disable storage.
    }
  }, []);

  const save = async (file?: File) => {
    setIsUploading(true);
    try {
      let url = '';
      if (file) {
        url = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result));
          reader.onerror = reader.onabort = () => reject(new Error('Read failed'));
          reader.readAsDataURL(file);
        });
        const image = new Image();
        image.src = url;
        await image.decode();
      }
      await onAvatarChange(url);
      toast({ title: file ? 'Avatar updated' : 'Avatar removed' });
    } catch {
      toast({ title: 'Could not save profile photo', variant: 'destructive' });
    } finally {
      setIsUploading(false);
    }
  };

  const handleFileSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/gif'].includes(file.type) ||
        !file.size || file.size > 5 * 1024 * 1024) {
      toast({ title: 'Choose a JPG, PNG or GIF up to 5MB', variant: 'destructive' });
      return;
    }
    void save(file);
  };

  return (
    <div className="flex flex-col items-center gap-4">
      <div className="relative group">
        <Avatar className="h-32 w-32 ring-4 ring-background shadow-lg flex-shrink-0">
          <AvatarImage 
            src={currentAvatar || '/placeholder.svg'}
            alt="Profile" 
            className={`object-cover w-full h-full ${isUploading ? 'opacity-50' : ''}`}
            style={{ objectFit: 'cover', objectPosition: 'center' }}
          />
          <AvatarFallback className="text-2xl">
            {userName?.charAt(0).toUpperCase() || 'U'}
          </AvatarFallback>
        </Avatar>
        
        {isUploading && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/50 rounded-full">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-white"></div>
          </div>
        )}

        <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity bg-black/50 rounded-full cursor-pointer">
          <Camera className="h-8 w-8 text-white" />
        </div>
      </div>

      <div className="flex gap-2">
        <Button 
          variant="outline" 
          size="sm" 
          disabled={isUploading}
          onClick={() => document.getElementById('photo-upload')?.click()}
          className="glass-card"
        >
          <Upload className="h-4 w-4 mr-2" />
          {isUploading ? 'Uploading...' : 'Upload Photo'}
        </Button>
        
        {currentAvatar && (
          <Button 
            variant="outline" 
            size="sm" 
            onClick={() => void save()}
            disabled={isUploading}
            className="text-destructive hover:text-destructive-foreground"
          >
            <X className="h-4 w-4 mr-2" />
            Remove
          </Button>
        )}
      </div>

      <Input
        id="photo-upload"
        type="file"
        aria-label="Choose profile photo"
        accept="image/jpeg,image/png,image/gif"
        onChange={handleFileSelect}
        className="hidden"
        disabled={isUploading}
      />
      
      <p className="text-xs text-muted-foreground text-center max-w-sm">
        Upload a profile photo. JPG, PNG or GIF up to 5MB.
      </p>
    </div>
  );
};