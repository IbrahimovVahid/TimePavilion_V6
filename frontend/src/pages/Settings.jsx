import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useTranslation } from 'react-i18next';
import Sidebar from '../components/Sidebar';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { User, Key, Bell, Moon } from 'lucide-react';
import { useToast } from '../hooks/use-toast';

const Settings = () => {
  const { user, changePin, updateUser } = useAuth();
  const { toast } = useToast();
  const { t } = useTranslation();
  
  const [currentPin, setCurrentPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [loading, setLoading] = useState(false);
  
  const [isEditingName, setIsEditingName] = useState(false);
  const [newName, setNewName] = useState(user?.name || '');
  const [isEditingEmail, setIsEditingEmail] = useState(false);
  const [newEmail, setNewEmail] = useState(user?.email || '');
  const [savingEmail, setSavingEmail] = useState(false);
  const [savingName, setSavingName] = useState(false);

  const handlePinChange = async (e) => {
    e.preventDefault();
    
    if (newPin !== confirmPin) {
      toast({
        title: t('settings.error'),
        description: 'PINs do not match',
        variant: 'destructive'
      });
      return;
    }
    
    if (newPin.length !== 4) {
      toast({
        title: t('settings.error'),
        description: 'PIN must be 4 digits',
        variant: 'destructive'
      });
      return;
    }

    setLoading(true);
    const result = await changePin(currentPin, newPin);
    setLoading(false);

    if (result.success) {
      toast({
        title: t('settings.success'),
        description: 'PIN changed successfully'
      });
      setCurrentPin('');
      setNewPin('');
      setConfirmPin('');
    } else {
      toast({
        title: t('settings.error'),
        description: result.error,
        variant: 'destructive'
      });
    }
  };
  
  const handleNameChange = async () => {
    if (!newName.trim()) {
      toast({
        title: 'Error',
        description: 'Name cannot be empty',
        variant: 'destructive'
      });
      return;
    }

    setSavingName(true);
    try {
      const response = await fetch(`${process.env.REACT_APP_BACKEND_URL}/api/users/${user.id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ name: newName.trim() })
      });
      
      if (response.ok) {
        const updatedUser = await response.json();
        // Update user in auth context
        if (updateUser) {
          updateUser(updatedUser);
        }
        toast({
          title: t('settings.success'),
          description: 'Name updated successfully'
        });
        setIsEditingName(false);
      } else {
        throw new Error('Failed to update name');
      }
    } catch (error) {
      console.error('Error updating name:', error);
      toast({
        title: 'Error',
        description: 'Failed to update name',
        variant: 'destructive'
      });
    } finally {
      setSavingName(false);
    }
  };

  const handleEmailChange = async () => {
    if (!newEmail.trim()) {
      toast({
        title: 'Error',
        description: 'Email cannot be empty',
        variant: 'destructive'
      });
      return;
    }

    setSavingEmail(true);
    try {
      const response = await fetch(`${process.env.REACT_APP_BACKEND_URL}/api/users/${user.id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ email: newEmail.trim() })
      });
      
      if (response.ok) {
        const updatedUser = await response.json();
        // Update user in auth context
        if (updateUser) {
          updateUser(updatedUser);
        }
        toast({
          title: t('settings.success'),
          description: 'Email updated successfully'
        });
        setIsEditingEmail(false);
      } else {
        throw new Error('Failed to update email');
      }
    } catch (error) {
      console.error('Error updating email:', error);
      toast({
        title: 'Error',
        description: 'Failed to update email',
        variant: 'destructive'
      });
    } finally {
      setSavingEmail(false);
    }
  };

  return (
    <div className="flex h-screen bg-gray-50 dark:bg-gray-900">
      <Sidebar />
      <div className="flex-1 overflow-y-auto">
        <div className="p-8">
          <h1 className="text-3xl font-bold text-gray-900 mb-8">{t('settings.title')}</h1>
          
          <div className="grid gap-6 max-w-2xl">
            {/* Profile Section */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <User className="w-5 h-5" />
                  {t('settings.profile')}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  <div>
                    <Label className="text-gray-700 font-medium">{t('common.name')}</Label>
                    <div className="flex gap-2">
                      <Input 
                        value={isEditingName ? newName : user?.name} 
                        disabled={!isEditingName}
                        onChange={(e) => setNewName(e.target.value)}
                        className={`${isEditingName ? 'bg-white border-2 border-blue-300 focus:border-blue-500' : 'bg-gray-50 border-gray-200'} transition-all`}
                      />
                      {!isEditingName ? (
                        <Button 
                          type="button"
                          onClick={() => {
                            setNewName(user?.name || '');
                            setIsEditingName(true);
                          }}
                          className="bg-blue-600 hover:bg-blue-700 text-white"
                        >
                          Edit
                        </Button>
                      ) : (
                        <>
                          <Button 
                            type="button"
                            onClick={handleNameChange}
                            disabled={savingName}
                            className="bg-green-600 hover:bg-green-700 text-white"
                          >
                            {savingName ? 'Saving...' : 'Save'}
                          </Button>
                          <Button 
                            type="button"
                            variant="outline"
                            onClick={() => {
                              setNewName(user?.name || '');
                              setIsEditingName(false);
                            }}
                            className="border-gray-300 hover:bg-gray-50"
                          >
                            Cancel
                          </Button>
                        </>
                      )}
                    </div>
                  </div>
                  <div>
                    <Label className="text-gray-700 font-medium">Email</Label>
                    <div className="flex gap-2">
                      <Input 
                        value={isEditingEmail ? newEmail : (user?.email || 'Not set')} 
                        onChange={(e) => setNewEmail(e.target.value)}
                        disabled={!isEditingEmail}
                        type="email"
                        placeholder="your.email@example.com"
                        className={`${isEditingEmail ? 'bg-white border-2 border-blue-300 focus:border-blue-500' : 'bg-gray-50 border-gray-200'} transition-all`}
                      />
                      {!isEditingEmail ? (
                        <Button 
                          type="button"
                          onClick={() => {
                            setNewEmail(user?.email || '');
                            setIsEditingEmail(true);
                          }}
                          className="bg-blue-600 hover:bg-blue-700 text-white"
                        >
                          Edit
                        </Button>
                      ) : (
                        <>
                          <Button 
                            type="button"
                            onClick={handleEmailChange}
                            disabled={savingEmail}
                            className="bg-green-600 hover:bg-green-700 text-white"
                          >
                            {savingEmail ? 'Saving...' : 'Save'}
                          </Button>
                          <Button 
                            type="button"
                            variant="outline"
                            onClick={() => {
                              setNewEmail(user?.email || '');
                              setIsEditingEmail(false);
                            }}
                            className="border-gray-300 hover:bg-gray-50"
                          >
                            Cancel
                          </Button>
                        </>
                      )}
                    </div>
                  </div>
                  <div>
                    <Label>{t('team.department')}</Label>
                    <Input value={user?.department} disabled />
                  </div>
                  <div>
                    <Label>{t('team.role')}</Label>
                    <Input value={user?.role} disabled />
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Change PIN Section */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Key className="w-5 h-5" />
                  {t('settings.changePin')}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <form onSubmit={handlePinChange} className="space-y-4">
                  <div>
                    <Label>{t('settings.currentPin')}</Label>
                    <Input
                      type="password"
                      maxLength={4}
                      value={currentPin}
                      onChange={(e) => setCurrentPin(e.target.value)}
                      required
                    />
                  </div>
                  <div>
                    <Label>{t('settings.newPin')}</Label>
                    <Input
                      type="password"
                      maxLength={4}
                      value={newPin}
                      onChange={(e) => setNewPin(e.target.value)}
                      required
                    />
                  </div>
                  <div>
                    <Label>{t('settings.confirmPin')}</Label>
                    <Input
                      type="password"
                      maxLength={4}
                      value={confirmPin}
                      onChange={(e) => setConfirmPin(e.target.value)}
                      required
                    />
                  </div>
                  <Button type="submit" disabled={loading}>
                    {loading ? t('common.loading') : t('common.save')}
                  </Button>
                </form>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Settings;